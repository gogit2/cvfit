package com.cvfit.dto.ai;

import com.cvfit.dto.CandidateProfile;
import com.cvfit.dto.JobProfile;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/** AI step 1 output (contracts/ai-outputs.md). */
public record ExtractionOutput(
        @NotNull @Valid CandidateProfile candidateProfile,
        @NotNull @Valid JobProfile jobProfile) {
}
