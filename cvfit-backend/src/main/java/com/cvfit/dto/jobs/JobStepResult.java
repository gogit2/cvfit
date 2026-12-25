package com.cvfit.dto.jobs;

import java.util.List;

/** Checked judgements for the batch and the next allowed step. */
public record JobStepResult(List<Judgement> judgements, AgentStep nextStep) {

    public record Judgement(String itemId, FitLabel label, String reason, String quote, boolean quoteVerified) {
    }
}
