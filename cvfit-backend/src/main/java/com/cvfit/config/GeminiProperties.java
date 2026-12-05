package com.cvfit.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Google Gemini settings. {@code trainingUse=true} (free tier) means Google may use submitted
 * content to improve its products, so users must give an extra explicit consent (FR-008).
 */
@ConfigurationProperties("cvfit.gemini")
public record GeminiProperties(
        String apiKey,
        @DefaultValue("gemini-3.6-flash") String model,
        @DefaultValue("https://generativelanguage.googleapis.com") String baseUrl,
        @DefaultValue("60") int timeoutSeconds,
        @DefaultValue("true") boolean trainingUse) {

    @Override
    public String toString() {
        return "GeminiProperties[model=" + model + ", baseUrl=" + baseUrl + ", trainingUse=" + trainingUse + "]";
    }
}
