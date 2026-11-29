package com.cvfit.dto.ai;

import com.cvfit.dto.Suggestion;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** AI step 2 output. Contains no scores: all numbers are computed in code (research R6). */
public record MatchOutput(
        @NotNull @Size(min = 1, max = 40) List<@Valid @NotNull RequirementAssessment> assessments,
        @NotNull @Size(max = 4) List<@Valid @NotNull CategoryRationale> categoryRationales,
        @NotNull @Size(max = 15) List<@Valid @NotNull Suggestion> suggestions,
        @NotNull @Valid IntroText intro) {
}
