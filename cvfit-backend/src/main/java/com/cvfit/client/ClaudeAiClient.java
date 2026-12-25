package com.cvfit.client;

import com.cvfit.config.CvfitProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.util.LinkedHashMap;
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
    /** Room for the model's thinking on top of the prompt's answer budget. */
    static final int THINKING_TOKENS = 4_000;
    private static final Logger log = LoggerFactory.getLogger(ClaudeAiClient.class);

    private final WebClient webClient;
    private final CvfitProperties.Ai config;
    private final Duration backoff;
    /** The user's key; null on the shared bean. */
    private final String apiKey;

    @Autowired
    public ClaudeAiClient(WebClient aiWebClient, CvfitProperties properties) {
        this(aiWebClient, properties, Duration.ofSeconds(1));
    }

    ClaudeAiClient(WebClient aiWebClient, CvfitProperties properties, Duration backoff) {
        this(aiWebClient, properties.ai(), backoff, null);
    }

    private ClaudeAiClient(WebClient webClient, CvfitProperties.Ai config, Duration backoff, String apiKey) {
        this.webClient = webClient;
        this.config = config;
        this.backoff = backoff;
        this.apiKey = apiKey;
    }

    @Override
    public AiClient withKey(String key) {
        return new ClaudeAiClient(webClient, config, backoff, key);
    }

    @Override
    public String providerId() {
        return "CLAUDE";
    }

    /** GET /v1/models costs no tokens. */
    @Override
    public boolean isReachable() {
        try {
            webClient.get().uri("/v1/models")
                    .header("anthropic-version", ANTHROPIC_VERSION)
                    .retrieve().toBodilessEntity()
                    .block(Duration.ofSeconds(5));
            return true;
        } catch (WebClientResponseException e) {
            // Without a key the provider answers 401/403: it is up.
            return e.getStatusCode().value() < 500;
        } catch (RuntimeException e) {
            log.info("Availability check failed: provider=claude error={}", e.getClass().getSimpleName());
            return false;
        }
    }

    @Override
    public String complete(AiPrompt prompt) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new CvfitException(ErrorCode.API_KEY_REQUIRED);
        }
        Map<String, Object> body = requestBody(prompt);

        int attempts = 2; // first try + one retry on transient failures
        for (int attempt = 1; attempt <= attempts; attempt++) {
            long start = System.nanoTime();
            try {
                JsonNode response = webClient.post()
                        .uri("/v1/messages")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-api-key", apiKey)
                        .header("anthropic-version", ANTHROPIC_VERSION)
                        .bodyValue(body)
                        .httpRequest(r -> responseTimeout(r, prompt))
                        .retrieve()
                        .bodyToMono(JsonNode.class)
                        .block(Duration.ofSeconds(prompt.timeoutOr(config.timeoutSeconds()) + 5L));
                checkStopReason(response, prompt);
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
                    throw new CvfitException(errorCode(status, providerError(e, "message")));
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

    /** Problems the user can fix on their own account get their own codes. */
    private static ErrorCode errorCode(int status, String message) {
        if (status == 401 || status == 403) {
            return ErrorCode.API_KEY_INVALID;
        }
        boolean noCredit = status == 402 || (message != null && message.toLowerCase().contains("credit balance"));
        return noCredit || status == 429 ? ErrorCode.AI_ACCOUNT_LIMIT : ErrorCode.AI_UNAVAILABLE;
    }

    /**
     * Current Claude models reject {@code temperature} with a 400, so it is never sent. Their thinking
     * counts toward {@code max_tokens}, so the prompt's answer budget gets extra room for it.
     */
    private Map<String, Object> requestBody(AiPrompt prompt) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", prompt.model() == null ? config.model() : prompt.model());
        body.put("max_tokens", prompt.maxTokens() + THINKING_TOKENS);
        if (config.effort() != null && !config.effort().isBlank()) {
            body.put("output_config", Map.of("effort", config.effort().strip()));
        }
        body.put("system", prompt.system());
        body.put("messages", List.of(Map.of("role", "user", "content", prompt.user())));
        return body;
    }

    /** A refused or cut-off answer is unusable and would fail the same way again, so it is not retried. */
    private static void checkStopReason(JsonNode response, AiPrompt prompt) {
        String reason = response == null ? "" : response.path("stop_reason").asText();
        if ("refusal".equals(reason) || "max_tokens".equals(reason)
                || "model_context_window_exceeded".equals(reason)) {
            log.warn("AI answer unusable: promptId={} stopReason={}", prompt.promptId(), reason);
            throw new CvfitException(ErrorCode.AI_INVALID_OUTPUT);
        }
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
