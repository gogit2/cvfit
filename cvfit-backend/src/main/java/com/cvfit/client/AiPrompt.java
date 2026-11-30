package com.cvfit.client;

/**
 * One AI request. {@code system} carries rules; {@code user} carries tagged, untrusted data.
 * {@code timeoutSeconds} optionally overrides the provider's default response timeout (hosted
 * providers only; research 004 R10). {@link #toString()} deliberately omits the prompt text so it
 * can never be logged by accident.
 */
public record AiPrompt(String promptId, String system, String user, double temperature, int maxTokens,
                       Integer timeoutSeconds) {

    public AiPrompt(String promptId, String system, String user, double temperature, int maxTokens) {
        this(promptId, system, user, temperature, maxTokens, null);
    }

    public AiPrompt withUser(String newUser) {
        return new AiPrompt(promptId, system, newUser, temperature, maxTokens, timeoutSeconds);
    }

    public AiPrompt withTimeout(int seconds) {
        return new AiPrompt(promptId, system, user, temperature, maxTokens, seconds);
    }

    /** The timeout to use: this prompt's override, else the provider default. */
    public int timeoutOr(int providerDefault) {
        return timeoutSeconds == null ? providerDefault : timeoutSeconds;
    }

    @Override
    public String toString() {
        return "AiPrompt[promptId=" + promptId + ", temperature=" + temperature + ", maxTokens=" + maxTokens
                + ", timeoutSeconds=" + timeoutSeconds + "]";
    }
}
