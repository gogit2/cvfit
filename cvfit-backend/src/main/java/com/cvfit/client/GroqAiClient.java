package com.cvfit.client;

import com.cvfit.config.GroqProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.netty.channel.ChannelOption;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.ExchangeStrategies;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.netty.http.client.HttpClient;

/**
 * Groq via its OpenAI-compatible chat API in JSON mode. The free plan allows few tokens per minute, so
 * the answer size is capped to fit and a 429 is retried once after the wait Groq asks for, when that is
 * no longer than the request's timeout. Logs status, error code, duration and token counts only; never
 * the key, prompt text or Groq's error message (it names the user's organization).
 */
@Component
public class GroqAiClient implements AiClient {

    private static final Logger log = LoggerFactory.getLogger(GroqAiClient.class);
    private static final ObjectMapper ERROR_MAPPER = new ObjectMapper();

    /** Room for the model's thinking, which counts as answer tokens. */
    static final int THINKING_TOKENS = 2_000;
    /** Smallest useful answer; a prompt that leaves less is sent anyway and Groq decides. */
    static final int MIN_ANSWER_TOKENS = 1_000;

    private final WebClient webClient;
    private final GroqProperties config;
    private final Duration backoff;
    /** The user's key; null on the shared bean. */
    private final String apiKey;

    @Autowired
    public GroqAiClient(WebClient.Builder builder, GroqProperties config) {
        this(buildWebClient(builder, config), config, Duration.ofSeconds(1));
    }

    GroqAiClient(WebClient webClient, GroqProperties config, Duration backoff) {
        this(webClient, config, backoff, null);
    }

    private GroqAiClient(WebClient webClient, GroqProperties config, Duration backoff, String apiKey) {
        this.webClient = webClient;
        this.config = config;
        this.backoff = backoff;
        this.apiKey = apiKey;
    }

    static WebClient buildWebClient(WebClient.Builder builder, GroqProperties config) {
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
        return new GroqAiClient(webClient, config, backoff, key);
    }

    @Override
    public String providerId() {
        return "GROQ";
    }

    @Override
    public boolean isReachable() {
        try {
            webClient.get().uri("/v1/models")
                    .retrieve().toBodilessEntity()
                    .block(Duration.ofSeconds(5));
            return true;
        } catch (WebClientResponseException e) {
            // Without a key the provider answers 401/403: it is up.
            return e.getStatusCode().value() < 500;
        } catch (RuntimeException e) {
            log.info("Availability check failed: provider=groq error={}", e.getClass().getSimpleName());
            return false;
        }
    }

    @Override
    public String complete(AiPrompt prompt) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new CvfitException(ErrorCode.API_KEY_REQUIRED);
        }
        int wanted = prompt.maxTokens() + THINKING_TOKENS;
        int allowed = Math.min(wanted, Math.max(MIN_ANSWER_TOKENS, config.tokensPerMinute() - estimateTokens(prompt)));
        Map<String, Object> body = body(prompt, allowed);

        int attempts = 2;
        for (int attempt = 1; attempt <= attempts; attempt++) {
            long start = System.nanoTime();
            Duration wait = backoff;
            try {
                JsonNode response = webClient.post()
                        .uri("/v1/chat/completions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .headers(h -> h.setBearerAuth(apiKey))
                        .bodyValue(body)
                        .httpRequest(r -> responseTimeout(r, prompt))
                        .retrieve()
                        .bodyToMono(JsonNode.class)
                        .block(Duration.ofSeconds(prompt.timeoutOr(config.timeoutSeconds()) + 5L));
                String text = extractText(response, prompt, allowed < wanted);
                log.info("AI call ok: provider=groq model={} promptId={} attempt={} durationMs={} inputTokens={} "
                                + "outputTokens={}", config.model(), prompt.promptId(), attempt, elapsedMs(start),
                        response.path("usage").path("prompt_tokens").asInt(),
                        response.path("usage").path("completion_tokens").asInt());
                return text;
            } catch (WebClientResponseException e) {
                int status = e.getStatusCode().value();
                String code = providerError(e);
                log.warn("AI call failed: provider=groq promptId={} attempt={} status={} providerCode={} "
                        + "durationMs={}", prompt.promptId(), attempt, status, code, elapsedMs(start));
                boolean badJson = status == 400 && "json_validate_failed".equals(code);
                if (!(status == 429 || status >= 500 || badJson) || attempt == attempts) {
                    throw new CvfitException(badJson ? ErrorCode.AI_INVALID_OUTPUT : errorCode(status));
                }
                if (status == 429) {
                    wait = retryAfter(e);
                    if (wait.toSeconds() > prompt.timeoutOr(config.timeoutSeconds())) {
                        throw new CvfitException(ErrorCode.AI_ACCOUNT_LIMIT);
                    }
                }
            } catch (CvfitException e) {
                throw e;
            } catch (RuntimeException e) {
                log.warn("AI call failed: provider=groq promptId={} attempt={} error={} durationMs={}",
                        prompt.promptId(), attempt, e.getClass().getSimpleName(), elapsedMs(start));
                if (attempt == attempts) {
                    throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
                }
            }
            sleep(wait);
        }
        throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
    }

    private Map<String, Object> body(AiPrompt prompt, int maxTokens) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", config.model());
        body.put("messages", List.of(
                Map.of("role", "system", "content", prompt.system()),
                Map.of("role", "user", "content", prompt.user())));
        body.put("temperature", prompt.temperature());
        body.put("max_completion_tokens", maxTokens);
        body.put("response_format", Map.of("type", "json_object"));
        if (config.effort() != null && !config.effort().isBlank()) {
            body.put("reasoning_effort", config.effort());
        }
        return body;
    }

    /** On the high side (about 3 characters per token), so a request is not refused for its size. */
    private static int estimateTokens(AiPrompt prompt) {
        return (prompt.system().length() + prompt.user().length()) / 3;
    }

    /** 413 means the request alone is over the account's tokens per minute. */
    private static ErrorCode errorCode(int status) {
        return switch (status) {
            case 401, 403 -> ErrorCode.API_KEY_INVALID;
            case 413, 429 -> ErrorCode.AI_ACCOUNT_LIMIT;
            default -> ErrorCode.AI_UNAVAILABLE;
        };
    }

    /** Groq sends the wait in seconds, sometimes with a fraction. */
    private Duration retryAfter(WebClientResponseException e) {
        String seconds = e.getHeaders().getFirst(HttpHeaders.RETRY_AFTER);
        try {
            return seconds == null ? backoff : Duration.ofMillis((long) Math.ceil(Double.parseDouble(seconds) * 1000));
        } catch (NumberFormatException ex) {
            return backoff;
        }
    }

    /** {@code capped}: the answer was given less room than asked for, so a cut answer is the account's limit. */
    private static String extractText(JsonNode response, AiPrompt prompt, boolean capped) {
        JsonNode choice = response == null ? null : response.path("choices").path(0);
        String text = choice == null ? "" : choice.path("message").path("content").asText("");
        boolean cut = choice != null && "length".equals(choice.path("finish_reason").asText());
        if (cut || text.isBlank()) {
            log.warn("AI answer unusable: provider=groq promptId={} cut={} capped={}", prompt.promptId(), cut, capped);
            throw new CvfitException(cut && capped ? ErrorCode.AI_ACCOUNT_LIMIT : ErrorCode.AI_INVALID_OUTPUT);
        }
        return text;
    }

    /** Groq errors look like {"error":{"message":"...","type":"...","code":"rate_limit_exceeded"}}. */
    private static String providerError(WebClientResponseException e) {
        try {
            JsonNode err = ERROR_MAPPER.readTree(e.getResponseBodyAsString()).path("error");
            String code = err.path("code").asText(err.path("type").asText(""));
            return code.matches("[a-z0-9_]{1,60}") ? code : null;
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
