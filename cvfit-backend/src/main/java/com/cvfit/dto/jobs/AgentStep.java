package com.cvfit.dto.jobs;

import jakarta.validation.constraints.NotNull;

/** One allowed action in a board window (FR-011). There is deliberately no free-form action. */
public record AgentStep(@NotNull Type type, Integer termIndex, String itemId) {

    public enum Type { SEARCH, SCROLL, NEXT_PAGE, OPEN_JOB, STOP }

    public static AgentStep of(Type type) {
        return new AgentStep(type, null, null);
    }

    public static AgentStep search(int termIndex) {
        return new AgentStep(Type.SEARCH, termIndex, null);
    }

    public static AgentStep open(String itemId) {
        return new AgentStep(Type.OPEN_JOB, null, itemId);
    }
}
