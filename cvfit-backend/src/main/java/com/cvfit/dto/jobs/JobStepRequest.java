package com.cvfit.dto.jobs;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** A small batch of items read from one board, plus what the session has done so far. */
public record JobStepRequest(
        Boolean consent,
        String option,
        Boolean trainingConsent,
        @NotNull JobBoard board,
        @NotNull @Valid JobSeekerProfile profile,
        @NotEmpty @Size(max = 6) List<@NotBlank @Size(min = 2, max = 80) String> searchTerms,
        @Size(max = 100) String location,
        @NotNull @Size(max = 10) List<@NotNull @Valid Item> items,
        @NotNull @Valid Session session) {

    public enum ItemType { AD, POST }

    /** Text read from the page. Links stay in the browser: judging does not need them. */
    public record Item(
            @NotBlank @Size(max = 200) String id,
            @NotNull ItemType type,
            @Size(max = 300) String title,
            @Size(max = 200) String company,
            @Size(max = 200) String place,
            @Size(max = 100) String date,
            @NotBlank @Size(max = 2000) String text) {
    }

    public record Session(
            @Min(0) @Max(60) int steps,
            @Min(0) @Max(15) int pages,
            @NotNull @Size(max = 6) List<@NotNull @Min(0) @Max(5) Integer> usedTermIndexes,
            boolean atEnd,
            boolean hasNextPage,
            @Min(0) int fitCount) {
    }
}
