package com.cvfit.dto.power.ai;

import com.cvfit.dto.AssessmentStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Step 2 output of Power my CV (contracts/power-answer.md, data-model.md). */
public record PowerRewriteOutput(
        @NotNull @Size(max = 40) List<@Valid @NotNull Coverage> coverageBefore,
        @NotNull @Size(max = 60) List<@Valid @NotNull Edit> edits,
        @NotNull @Size(max = 20) List<@Valid @NotNull Reorder> reorders,
        @NotNull @Size(max = 40) List<@Valid @NotNull GapSuggestion> gaps) {

    public enum EditType { REWORD, SURFACE, SHORTEN }

    public record Coverage(
            @NotBlank String requirementId,
            @NotNull AssessmentStatus status,
            @NotNull @Size(max = 10) List<@NotBlank String> segmentIds) {
    }

    public record Edit(
            @NotBlank String segmentId,
            @NotBlank @Size(max = 2000) String newText,
            @NotNull EditType type,
            @NotNull @Size(min = 1, max = 5) List<@NotBlank String> requirementIds,
            @NotNull @Size(min = 1, max = 3) List<@NotBlank @Size(max = 300) String> evidence,
            @NotBlank @Size(max = 200) String reason) {
    }

    public record Reorder(
            @NotBlank String groupId,
            @NotNull @Size(min = 2, max = 50) List<@NotBlank String> order,
            @NotNull @Size(min = 1, max = 5) List<@NotBlank String> requirementIds,
            @NotBlank @Size(max = 200) String reason) {
    }

    public record GapSuggestion(
            @NotBlank String requirementId,
            @NotBlank @Size(max = 300) String suggestion) {
    }
}
