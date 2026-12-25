package com.cvfit.client;

import com.cvfit.config.GeminiProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.netty.channel.ChannelOption;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.ExchangeStrategies;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.netty.http.client.HttpClient;

/**
 * Google Gemini via REST {@code generateContent} in JSON mode (research R4). Retries once on
 * 429/5xx/timeouts, then {@code AI_UNAVAILABLE}. Logs status, provider error message (no user
 * content), duration and token counts only; never the key or prompt text.
 */
@Component
public class GeminiAiClient implements AiClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiAiClient.class);
    private static final ObjectMapper ERROR_MAPPER = new ObjectMapper();

    private final WebClient webClient;
    private final GeminiProperties config;
    private final Duration backoff;
    /** The user's key; null on the shared bean. */
    private final String apiKey;

    @Autowired
    public GeminiAiClient(WebClient.Builder builder, GeminiProperties config) {
        this(buildWebClient(builder, config), config, Duration.ofSeconds(1));
    }

    GeminiAiClient(WebClient webClient, GeminiProperties config, Duration backoff) {
        this(webClient, config, backoff, null);
    }

    private GeminiAiClient(WebClient webClient, GeminiProperties config, Duration backoff, String apiKey) {
        this.webClient = webClient;
        this.config = config;
        this.backoff = backoff;
        this.apiKey = apiKey;
    }

    static WebClient buildWebClient(WebClient.Builder builder, GeminiProperties config) {
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 5_000)
                .responseTimeout(Duration.ofSeconds(config.timeoutSeconds()));
        return builder.clone()
                .baseUrl(config.baseUrl())
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .exchangeStrategies(ExchangeStrategies.builder()
                        .codecs(c -> c.defaultCodecs().maxInMemorySize(2 * 1024 * 1024))
                        .build())
                .build();
    }

    @Override
    public AiClient withKey(String key) {
        return new GeminiAiClient(webClient, config, backoff, key);
    }

    @Override
    public String providerId() {
        return "GEMINI";
    }

    @Override
    public boolean isReachable() {
        try {
            webClient.get().uri("/v1beta/models/{model}", config.model())
                    .retrieve().toBodilessEntity()
                    .block(Duration.ofSeconds(5));
            return true;
        } catch (WebClientResponseException e) {
            // Without a key the provider answers 401/403: it is up.
            return e.getStatusCode().value() < 500;
        } catch (RuntimeException e) {
            log.info("Availability check failed: provider=gemini error={}", e.getClass().getSimpleName());
            return false;
        }
    }

    @Override
    public String complete(AiPrompt prompt) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new CvfitException(ErrorCode.API_KEY_REQUIRED);
        }
        Map<String, Object> body = Map.of(
                "systemInstruction", Map.of("parts", List.of(Map.of("text", prompt.system()))),
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt.user())))),
                "generationConfig", Map.of(
                        "temperature", prompt.temperature(),
                        "maxOutputTokens", prompt.maxTokens(),
                        "responseMimeType", "application/json"));

        int attempts = 2;
        for (int attempt = 1; attempt <= attempts; attempt++) {
            long start = System.nanoTime();
            try {
                JsonNode response = webClient.post()
                        .uri("/v1beta/models/{model}:generateContent", config.model())
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-goog-api-key", apiKey)
                        .bodyValue(body)
                        .httpRequest(r -> responseTimeout(r, prompt))
                        .retrieve()
                        .bodyToMono(JsonNode.class)
                        .block(Duration.ofSeconds(prompt.timeoutOr(config.timeoutSeconds()) + 5L));
                String text = extractText(response);
                log.info("AI call ok: provider=gemini model={} promptId={} attempt={} durationMs={} inputTokens={} "
                                + "outputTokens={}", config.model(), prompt.promptId(), attempt, elapsedMs(start),
                        response.path("usageMetadata").path("promptTokenCount").asInt(),
                        response.path("usageMetadata").path("candidatesTokenCount").asInt());
                return text;
            } catch (WebClientResponseException e) {
                int status = e.getStatusCode().value();
                log.warn("AI call failed: provider=gemini promptId={} attempt={} status={} providerMessage={} "
                        + "durationMs={}", prompt.promptId(), attempt, status, providerError(e), elapsedMs(start));
                if (!(status == 429 || status >= 500) || attempt == attempts) {
                    throw new CvfitException(errorCode(status, providerError(e)));
                }
            } catch (CvfitException e) {
                throw e;
            } catch (RuntimeException e) {
                log.warn("AI call failed: provider=gemini promptId={} attempt={} error={} durationMs={}",
                        prompt.promptId(), attempt, e.getClass().getSimpleName(), elapsedMs(start));
                if (attempt == attempts) {
                    throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
                }
            }
            sleep(backoff);
        }
        throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
    }

    /** Problems the user can fix on their own account get their own codes. Gemini answers 400 to a wrong key. */
    private static ErrorCode errorCode(int status, String message) {
        if (status == 401 || status == 403
                || (status == 400 && message != null && message.toLowerCase().contains("api key"))) {
            return ErrorCode.API_KEY_INVALID;
        }
        return status == 429 ? ErrorCode.AI_ACCOUNT_LIMIT : ErrorCode.AI_UNAVAILABLE;
    }

    private static String extractText(JsonNode response) {
        JsonNode parts = response == null ? null : response.path("candidates").path(0).path("content").path("parts");
        if (parts == null || !parts.isArray() || parts.isEmpty()) {
            throw new CvfitException(ErrorCode.AI_INVALID_OUTPUT);
        }
        StringBuilder sb = new StringBuilder();
        parts.forEach(p -> sb.append(p.path("text").asText("")));
        return sb.toString();
    }

    /** Gemini errors look like {"error":{"code":429,"message":"...","status":"RESOURCE_EXHAUSTED"}}. */
    private static String providerError(WebClientResponseException e) {
        try {
            JsonNode err = ERROR_MAPPER.readTree(e.getResponseBodyAsString()).path("error");
            String status = err.path("status").asText(null);
            String message = err.path("message").isTextual() ? err.path("message").asText() : null;
            if (message == null) {
                return status;
            }
            message = message.replaceAll("[\\r\\n]+", " ");
            message = message.length() > 200 ? message.substring(0, 200) + "…" : message;
            return status == null ? message : status + ": " + message;
        } catch (Exception ex) {
            return null;
        }
    }

    private static long elapsedMs(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }

    private static void sleep(Duration d) {
        try {
            Thread.sleep(d.toMillis());
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
        }
    }

    /** Per-request response timeout when the prompt overrides the provider default. */
    private static void responseTimeout(org.springframework.http.client.reactive.ClientHttpRequest request,
                                        AiPrompt prompt) {
        if (prompt.timeoutSeconds() != null
                && request.getNativeRequest() instanceof reactor.netty.http.client.HttpClientRequest native_) {
            native_.responseTimeout(Duration.ofSeconds(prompt.timeoutSeconds()));
        }
    }
}
