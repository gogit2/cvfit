package com.cvfit.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** One atomic job requirement; {@code text} is always English (FR-017b). */
public record JobRequirement(
        @NotNull @Pattern(regexp = "^R([1-9]|[1-3][0-9]|40)$") String id,
        @NotBlank @Size(max = 300) String text,
        @NotNull RequirementCategory category,
        @NotNull Priority priority) {
}
