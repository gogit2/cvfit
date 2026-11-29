package com.cvfit.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** A truthful improvement suggestion (FR-011). */
public record Suggestion(
        @NotNull SuggestionType type,
        @NotBlank @Size(max = 300) String text,
        String relatedRequirementId) {
}
