package com.cvfit.dto.jobs.ai;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Raw AI output of prompt job-plan-v1; everything is checked against the CV afterwards. */
public record JobPlanOutput(
        @Size(max = 200) String headline,
        @DecimalMin("0") @DecimalMax("60") Double totalYearsExperience,
        @NotNull @Size(max = 80) List<@NotNull @Valid Skill> skills,
        @NotNull @Size(max = 10) List<@NotBlank @Size(max = 200) String> titles,
        @NotNull @Size(max = 15) List<@NotBlank @Size(max = 100) String> languages,
        @NotNull @Size(max = 6) List<@NotBlank @Size(min = 2, max = 80) String> searchTerms) {

    public record Skill(@NotBlank @Size(max = 100) String name, @NotBlank @Size(max = 300) String evidence) {
    }
}
