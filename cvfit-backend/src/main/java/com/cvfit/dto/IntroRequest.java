package com.cvfit.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/** Body of POST /api/v1/intros: profiles previously returned by an analysis (research R7). */
public record IntroRequest(
        @Valid @NotNull CandidateProfile candidateProfile,
        @Valid @NotNull JobProfile jobProfile,
        @Valid @NotNull IntroOptions options,
        String option,
        Boolean trainingConsent) {

    /** Backward-compatible constructor (default option, no training consent). */
    public IntroRequest(CandidateProfile candidateProfile, JobProfile jobProfile, IntroOptions options) {
        this(candidateProfile, jobProfile, options, null, null);
    }
}
