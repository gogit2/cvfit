package com.cvfit.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

public record ManualIntroPromptRequest(
        @Valid @NotNull CandidateProfile candidateProfile,
        @Valid @NotNull JobProfile jobProfile,
        @Valid @NotNull IntroOptions options) {
}
