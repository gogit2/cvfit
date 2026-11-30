package com.cvfit.client;

/**
 * Provider-agnostic AI access (Principle IV). Implementations return the model's raw text output
 * and throw {@link com.cvfit.error.CvfitException} with {@code AI_UNAVAILABLE} on transport failure.
 */
public interface AiClient {

    String complete(AiPrompt prompt);

    /** Provider id ("CLAUDE", "OLLAMA", "GEMINI"); used by {@link AiClientRegistry}. */
    default String providerId() {
        return null;
    }

    /** Cheap reachability check (no tokens), at most ~5 s; must never throw. */
    default boolean isReachable() {
        return true;
    }
}
