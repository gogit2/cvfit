package com.cvfit.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Groq settings. {@code tokensPerMinute} is the account's limit for the model: Groq refuses a request
 * whose prompt plus allowed answer is larger, so answers are capped to fit. The default is the free plan.
 */
@ConfigurationProperties("cvfit.groq")
public record GroqProperties(
        @DefaultValue("openai/gpt-oss-120b") String model,
        @DefaultValue("https://api.groq.com/openai") String baseUrl,
        @DefaultValue("60") int timeoutSeconds,
        @DefaultValue("low") String effort,
        @DefaultValue("8000") int tokensPerMinute) {
}
