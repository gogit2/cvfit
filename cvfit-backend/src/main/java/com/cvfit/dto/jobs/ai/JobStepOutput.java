package com.cvfit.dto.jobs.ai;

import com.cvfit.dto.jobs.AgentStep;
import com.cvfit.dto.jobs.FitLabel;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Raw AI output of prompt job-step-v1. */
public record JobStepOutput(
        @NotNull @Size(max = 10) List<@NotNull @Valid ItemJudgement> judgements,
        @NotNull @Valid AgentStep nextStep) {

    public record ItemJudgement(
            @NotBlank String id,
            @NotNull Boolean jobOpening,
            @NotNull FitLabel label,
            @NotBlank @Size(max = 200) String reason,
            @Size(max = 300) String quote) {
    }
}
