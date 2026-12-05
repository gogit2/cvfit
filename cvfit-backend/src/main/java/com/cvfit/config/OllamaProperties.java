package com.cvfit.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Local Ollama settings, used when {@code cvfit.ai.provider=ollama}. Local models are slower than
 * hosted ones, so the timeout is longer. {@code numCtx} is the context window in tokens: 8192 fits a
 * typical 1–3 page CV; very long CVs need more (and more memory).
 */
@ConfigurationProperties("cvfit.ollama")
public record OllamaProperties(
        @DefaultValue("http://localhost:11434") String baseUrl,
        @DefaultValue("qwen2.5:7b-instruct") String model,
        @DefaultValue("300") int timeoutSeconds,
        @DefaultValue("8192") int numCtx) {
}
