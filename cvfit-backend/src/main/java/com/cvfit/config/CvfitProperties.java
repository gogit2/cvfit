package com.cvfit.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Application configuration, sourced from environment variables (see application.yml).
 * {@code clientIpHeader}: header the host's own proxy always overwrites with the visitor's address; empty = none.
 */
@ConfigurationProperties("cvfit")
public record CvfitProperties(
        Ai ai,
        @DefaultValue("http://localhost:4200") List<String> allowedOrigins,
        @DefaultValue List<String> trustedProxies,
        Rate rate,
        @DefaultValue("") String clientIpHeader) {

    @org.springframework.boot.context.properties.bind.ConstructorBinding
    public CvfitProperties {
    }

    /** Shape without a client IP header (tests). */
    public CvfitProperties(Ai ai, List<String> allowedOrigins, List<String> trustedProxies, Rate rate) {
        this(ai, allowedOrigins, trustedProxies, rate, "");
    }

    public record Ai(
            @DefaultValue("claude-sonnet-5-5") String model,
            @DefaultValue("https://api.anthropic.com") String baseUrl,
            @DefaultValue("25") int timeoutSeconds,
            @DefaultValue("2") int maxRetries,
            @DefaultValue("low") String effort) {

        @org.springframework.boot.context.properties.bind.ConstructorBinding
        public Ai {
        }

        /** Shape without effort (tests); uses the default effort. */
        public Ai(String model, String baseUrl, int timeoutSeconds, int maxRetries) {
            this(model, baseUrl, timeoutSeconds, maxRetries, "low");
        }
    }

    public record Rate(
            @DefaultValue("10") int analysesPerHour,
            @DefaultValue("30") int introsPerHour,
            @DefaultValue("30") int manualPerHour,
            @DefaultValue("10") int powerPerHour,
            @DefaultValue("10") int jobPlansPerHour,
            @DefaultValue("300") int jobStepsPerHour) {

        @org.springframework.boot.context.properties.bind.ConstructorBinding
        public Rate {
        }

        /** Pre-004 shape (tests); newer limits use their defaults. */
        public Rate(int analysesPerHour, int introsPerHour, int manualPerHour) {
            this(analysesPerHour, introsPerHour, manualPerHour, 10, 10, 300);
        }
    }
}
