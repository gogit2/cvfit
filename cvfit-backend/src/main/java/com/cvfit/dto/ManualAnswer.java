package com.cvfit.dto;

import com.cvfit.dto.ai.CategoryRationale;
import com.cvfit.dto.ai.IntroText;
import com.cvfit.dto.ai.RequirementAssessment;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** The JSON answer a user pastes back from their own AI (contracts/manual-answer.md). */
public record ManualAnswer(
        @NotNull @Valid CandidateProfile candidateProfile,
        @NotNull @Valid JobProfile jobProfile,
        @NotNull @Size(min = 1, max = 40) List<@Valid @NotNull RequirementAssessment> assessments,
        @NotNull @Size(max = 4) List<@Valid @NotNull CategoryRationale> categoryRationales,
        @NotNull @Size(max = 15) List<@Valid @NotNull Suggestion> suggestions,
        @NotNull @Valid IntroText intro) {
}
