package com.cvfit.dto.power.ai;

import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.Keyword;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Step 1 output of Power my CV: job requirements only (research R5). */
public record PowerExtractOutput(
        @NotNull @Size(min = 1, max = 40) List<@Valid @NotNull JobRequirement> requirements,
        @NotNull @Size(max = 25) List<@Valid @NotNull Keyword> keywords) {
}
