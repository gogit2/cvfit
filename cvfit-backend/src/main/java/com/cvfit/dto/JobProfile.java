package com.cvfit.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Structured facts extracted from the job description (data-model.md). */
public record JobProfile(
        @Size(max = 200) String title,
        @NotNull Seniority seniority,
        @NotNull @Size(min = 1, max = 40) List<@Valid @NotNull JobRequirement> requirements,
        @NotNull @Size(max = 25) List<@Valid @NotNull Keyword> keywords) {

    @JsonIgnore
    @AssertTrue(message = "requirement ids must be unique")
    public boolean isRequirementIdsUnique() {
        if (requirements == null) {
            return true;
        }
        Set<String> ids = new HashSet<>();
        return requirements.stream().filter(r -> r != null).allMatch(r -> ids.add(r.id()));
    }
}
