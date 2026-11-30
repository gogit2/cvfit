package com.cvfit.client;

import com.cvfit.config.CvfitProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

/**
 * Claude Messages API client (research R3). Retries once on timeout/429/5xx, then fails with
 * {@code AI_UNAVAILABLE}. Logs only prompt ID, status, duration and token usage — never bodies or
 * the API key (Principle II).
 */
@Component
public class ClaudeAiClient implements AiClient {

    static final String ANTHROPIC_VERSION = "2023-06-01";
    private static final Logger log = LoggerFactory.getLogger(ClaudeAiClient.class);

    private final WebClient webClient;
    private final CvfitProperties.Ai config;
    private final Duration backoff;

    @Autowired
    public ClaudeAiClient(WebClient aiWebClient, CvfitProperties properties) {
        this(aiWebClient, properties, Duration.ofSeconds(1));
    }

    ClaudeAiClient(WebClient aiWebClient, CvfitProperties properties, Duration backoff) {
        this.webClient = aiWebClient;
        this.config = properties.ai();
        this.backoff = backoff;
    }

    @Override
    public String providerId() {
        return "CLAUDE";
    }

    /** GET /v1/models costs no tokens; false when no key is configured. */
    @Override
    public boolean isReachable() {
        if (config.apiKey() == null || config.apiKey().isBlank()) {
            return false;
        }
        try {
            webClient.get().uri("/v1/models")
                    .header("x-api-key", config.apiKey())
                    .header("anthropic-version", ANTHROPIC_VERSION)
                    .retrieve().toBodilessEntity()
                    .block(Duration.ofSeconds(5));
            return true;
        } catch (RuntimeException e) {
            log.info("Availability check failed: provider=claude error={}", e.getClass().getSimpleName());
            return false;
        }
    }

    @Override
    public String complete(AiPrompt prompt) {
        if (config.apiKey() == null || config.apiKey().isBlank()) {
            log.error("AI call skipped: promptId={} reason=missing-api-key", prompt.promptId());
            throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
        }
        Map<String, Object> body = Map.of(
                "model", config.model(),
                "max_tokens", prompt.maxTokens(),
                "temperature", prompt.temperature(),
                "system", prompt.system(),
                "messages", List.of(Map.of("role", "user", "content", prompt.user())));

        int attempts = 2; // first try + one retry on transient failures
        for (int attempt = 1; attempt <= attempts; attempt++) {
            long start = System.nanoTime();
            try {
                JsonNode response = webClient.post()
                        .uri("/v1/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-api-key", config.apiKey())
                        .header("anthropic-version", ANTHROPIC_VERSION)
                        .bodyValue(body)
                        .httpRequest(r -> responseTimeout(r, prompt))
                        .retrieve()
                        .bodyToMono(JsonNode.class)
                        .block(Duration.ofSeconds(prompt.timeoutOr(config.timeoutSeconds()) + 5L));
                String text = extractText(response);
                log.info("AI call ok: promptId={} attempt={} durationMs={} inputTokens={} outputTokens={}",
                        prompt.promptId(), attempt, elapsedMs(start),
                        response == null ? null : response.path("usage").path("input_tokens").asInt(),
                        response == null ? null : response.path("usage").path("output_tokens").asInt());
                return text;
            } catch (WebClientResponseException e) {
                int status = e.getStatusCode().value();
                log.warn("AI call failed: promptId={} attempt={} status={} errorType={} providerMessage={} durationMs={}",
                        prompt.promptId(), attempt, status, providerError(e, "type"), providerError(e, "message"),
                        elapsedMs(start));
                boolean transientError = status == 429 || status >= 500;
                if (!transientError || attempt == attempts) {
                    throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
                }
            } catch (CvfitException e) {
                throw e;
            } catch (RuntimeException e) {
                // Timeouts and connection errors. Log type only.
                log.warn("AI call failed: promptId={} attempt={} error={} durationMs={}",
                        prompt.promptId(), attempt, e.getClass().getSimpleName(), elapsedMs(start));
                if (attempt == attempts) {
                    throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
                }
            }
            sleep(backoff);
        }
        throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
    }

    private static String extractText(JsonNode response) {
        if (response == null || !response.path("content").isArray()) {
            throw new CvfitException(ErrorCode.AI_INVALID_OUTPUT);
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode block : response.path("content")) {
            if ("text".equals(block.path("type").asText())) {
                sb.append(block.path("text").asText());
            }
        }
        return sb.toString();
    }

    /**
     * Reads {@code error.type} / {@code error.message} from the provider's JSON error body (e.g.
     * "credit balance is too low"). These are provider-generated and contain no user content; a
     * non-JSON body yields null, so raw bodies are never logged. Messages are truncated.
     */
    static String providerError(WebClientResponseException e, String field) {
        try {
            JsonNode node = ERROR_MAPPER.readTree(e.getResponseBodyAsString()).path("error").path(field);
            if (!node.isTextual()) {
                return null;
            }
            String v = node.asText().replaceAll("[\\r\\n]+", " ");
            return v.length() > 200 ? v.substring(0, 200) + "…" : v;
        } catch (Exception ex) {
            return null;
        }
    }

    private static final com.fasterxml.jackson.databind.ObjectMapper ERROR_MAPPER =
            new com.fasterxml.jackson.databind.ObjectMapper();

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
