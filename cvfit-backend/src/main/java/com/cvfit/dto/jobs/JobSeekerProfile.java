package com.cvfit.dto.jobs;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** The job-related part of a CV used to judge fit; never holds contact details (Principle II). */
public record JobSeekerProfile(
        @Size(max = 200) String headline,
        @DecimalMin("0") @DecimalMax("60") Double totalYearsExperience,
        @NotNull @Size(max = 80) List<@NotBlank @Size(max = 100) String> skills,
        @NotNull @Size(max = 10) List<@NotBlank @Size(max = 200) String> titles,
        @NotNull @Size(max = 15) List<@NotBlank @Size(max = 100) String> languages) {
}
