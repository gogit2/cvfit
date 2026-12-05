package com.cvfit.client;

import com.cvfit.config.OllamaProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.fasterxml.jackson.databind.JsonNode;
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
 * Local model via Ollama's {@code /api/chat} (enabled with {@code cvfit.ai.provider=ollama}).
 * CV data never leaves the machine. JSON mode is requested; the output is still validated by
 * {@link StructuredAiCaller}. Retries once on 5xx/timeouts; logs no prompt or response text.
 */
@Component
public class OllamaAiClient implements AiClient {

    private static final Logger log = LoggerFactory.getLogger(OllamaAiClient.class);
    static final int OUTPUT_RESERVE_TOKENS = 2000;

    private final WebClient webClient;
    private final OllamaProperties config;
    private final Duration backoff;

    @Autowired
    public OllamaAiClient(WebClient.Builder builder, OllamaProperties config) {
        this(buildWebClient(builder, config), config, Duration.ofSeconds(1));
    }

    OllamaAiClient(WebClient webClient, OllamaProperties config, Duration backoff) {
        this.webClient = webClient;
        this.config = config;
        this.backoff = backoff;
    }

    static WebClient buildWebClient(WebClient.Builder builder, OllamaProperties config) {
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
    public String providerId() {
        return "OLLAMA";
    }

    /** Server answers GET /api/tags and the configured model is installed. */
    @Override
    public boolean isReachable() {
        try {
            JsonNode tags = webClient.get().uri("/api/tags").retrieve().bodyToMono(JsonNode.class)
                    .block(Duration.ofSeconds(5));
            if (tags == null) {
                return false;
            }
            for (JsonNode m : tags.path("models")) {
                String name = m.path("name").asText();
                if (name.equals(config.model()) || name.equals(config.model() + ":latest")) {
                    return true;
                }
            }
            log.info("Availability check: provider=ollama model {} not installed", config.model());
            return false;
        } catch (RuntimeException e) {
            log.info("Availability check failed: provider=ollama error={}", e.getClass().getSimpleName());
            return false;
        }
    }

    @Override
    public String complete(AiPrompt prompt) {
        Map<String, Object> body = Map.of(
                "model", config.model(),
                "stream", false,
                "format", "json",
                "messages", List.of(
                        Map.of("role", "system", "content", prompt.system()),
                        Map.of("role", "user", "content", prompt.user())),
                "options", Map.of(
                        "temperature", prompt.temperature(),
                        "num_predict", Math.min(prompt.maxTokens(), config.numCtx() / 2),
                        "num_ctx", config.numCtx()));

        // Rough estimate (~3 chars per token) plus room for a typical JSON answer: Ollama silently
        // truncates prompts that overflow num_ctx, which would degrade extraction without an error.
        long estimatedTokens = (prompt.system().length() + prompt.user().length()) / 3L + OUTPUT_RESERVE_TOKENS;
        if (estimatedTokens > config.numCtx()) {
            log.warn("Prompt may exceed context window: provider=ollama promptId={} estimatedTokens={} numCtx={} "
                    + "(raise CVFIT_OLLAMA_NUM_CTX)", prompt.promptId(), estimatedTokens, config.numCtx());
        }

        int attempts = 2;
        for (int attempt = 1; attempt <= attempts; attempt++) {
            long start = System.nanoTime();
            try {
                JsonNode response = webClient.post()
                        .uri("/api/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .bodyValue(body)
                        .retrieve()
                        .bodyToMono(JsonNode.class)
                        .block(Duration.ofSeconds(config.timeoutSeconds() + 5L));
                JsonNode content = response == null ? null : response.path("message").path("content");
                if (content == null || !content.isTextual()) {
                    throw new CvfitException(ErrorCode.AI_INVALID_OUTPUT);
                }
                log.info("AI call ok: provider=ollama model={} promptId={} attempt={} durationMs={} "
                                + "inputTokens={} outputTokens={}", config.model(), prompt.promptId(), attempt,
                        elapsedMs(start), response.path("prompt_eval_count").asInt(),
                        response.path("eval_count").asInt());
                return content.asText();
            } catch (WebClientResponseException e) {
                int status = e.getStatusCode().value();
                log.warn("AI call failed: provider=ollama promptId={} attempt={} status={} providerMessage={} "
                        + "durationMs={}", prompt.promptId(), attempt, status, providerError(e), elapsedMs(start));
                if (status < 500 || attempt == attempts) {
                    throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
                }
            } catch (CvfitException e) {
                throw e;
            } catch (RuntimeException e) {
                log.warn("AI call failed: provider=ollama promptId={} attempt={} error={} durationMs={}",
                        prompt.promptId(), attempt, e.getClass().getSimpleName(), elapsedMs(start));
                if (attempt == attempts) {
                    throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
                }
            }
            sleep(backoff);
        }
        throw new CvfitException(ErrorCode.AI_UNAVAILABLE);
    }

    /** Ollama errors look like {"error":"model 'x' not found"}; never contain prompt text. */
    private static String providerError(WebClientResponseException e) {
        try {
            JsonNode n = new com.fasterxml.jackson.databind.ObjectMapper()
                    .readTree(e.getResponseBodyAsString()).path("error");
            if (!n.isTextual()) {
                return null;
            }
            String v = n.asText().replaceAll("[\\r\\n]+", " ");
            return v.length() > 200 ? v.substring(0, 200) + "…" : v;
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
}
