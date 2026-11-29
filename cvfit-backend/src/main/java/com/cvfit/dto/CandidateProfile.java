package com.cvfit.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Structured facts extracted from the CV (data-model.md). Personal identifiers such as name,
 * email, phone and address are deliberately not modelled (data minimization, Principle II).
 */
public record CandidateProfile(
        @Size(max = 200) String headline,
        @DecimalMin("0") @DecimalMax("60") Double totalYearsExperience,
        @NotNull @Size(max = 80) List<@Valid @NotNull SkillItem> skills,
        @NotNull @Size(max = 30) List<@Valid @NotNull ExperienceItem> experience,
        @NotNull @Size(max = 10) List<@Valid @NotNull EducationItem> education,
        @NotNull @Size(max = 30) List<@NotNull @Size(max = 200) String> certifications,
        @NotNull @Size(max = 15) List<@NotNull @Size(max = 100) String> languages) {

    /** A skill with the verbatim CV text that supports it. */
    public record SkillItem(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Size(max = 300) String evidence) {
    }

    public record ExperienceItem(
            @Size(max = 200) String title,
            @Size(max = 200) String organization,
            @Size(max = 50) String start,
            @Size(max = 50) String end,
            @NotNull @Size(max = 10) List<@NotNull @Size(max = 300) String> highlights) {
    }

    public record EducationItem(
            @Size(max = 200) String degree,
            @Size(max = 200) String field,
            @Size(max = 200) String institution,
            @Size(max = 50) String year) {
    }
}
