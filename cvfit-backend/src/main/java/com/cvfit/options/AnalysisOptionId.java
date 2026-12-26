package com.cvfit.options;

import java.util.Arrays;
import java.util.Optional;

/** Analysis options a user can choose per analysis (spec 002). */
public enum AnalysisOptionId {
    CLAUDE("claude", Kind.SERVER, "CLAUDE"),
    LOCAL("local", Kind.SERVER, "OLLAMA"),
    GEMINI("gemini", Kind.SERVER, "GEMINI"),
    GROQ("groq", Kind.SERVER, "GROQ"),
    MANUAL("manual", Kind.MANUAL, null),
    OPEN_IN_CLAUDE("open-in-claude", Kind.MANUAL, null);

    public enum Kind { SERVER, MANUAL }

    private final String configKey;
    private final Kind kind;
    private final String provider;

    AnalysisOptionId(String configKey, Kind kind, String provider) {
        this.configKey = configKey;
        this.kind = kind;
        this.provider = provider;
    }

    public String configKey() {
        return configKey;
    }

    public Kind kind() {
        return kind;
    }

    /** Provider id of the AiClient serving this option; null for manual options. */
    public String provider() {
        return provider;
    }

    /** Hosted AIs run on the user's own account, with the key the user enters. */
    public boolean needsUserKey() {
        return this == CLAUDE || this == GEMINI || this == GROQ;
    }

    public static Optional<AnalysisOptionId> fromConfigKey(String key) {
        String k = key == null ? "" : key.strip().toLowerCase();
        return Arrays.stream(values()).filter(o -> o.configKey.equals(k)).findFirst();
    }

    /** Parses an API value such as "LOCAL"; empty for unknown values. */
    public static Optional<AnalysisOptionId> fromApi(String value) {
        if (value == null || value.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(valueOf(value.strip().toUpperCase()));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
