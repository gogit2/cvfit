package com.cvfit.dto.ai;

import com.cvfit.dto.AssessmentStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** AI classification of one job requirement; evidence is required for MET/PARTIAL. */
public record RequirementAssessment(
        @NotNull String requirementId,
        @NotNull AssessmentStatus status,
        @Size(max = 300) String cvEvidence,
        @Size(max = 200) String note) {
}
