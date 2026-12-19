package com.cvfit.dto.power.ai;

import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.Keyword;
import com.cvfit.dto.power.ai.PowerRewriteOutput.Coverage;
import com.cvfit.dto.power.ai.PowerRewriteOutput.Edit;
import com.cvfit.dto.power.ai.PowerRewriteOutput.GapSuggestion;
import com.cvfit.dto.power.ai.PowerRewriteOutput.Reorder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Pasted answer for the manual options: requirements + the rewrite fields. */
public record PowerManualAnswer(
        @NotNull @Size(min = 1, max = 40) List<@Valid @NotNull JobRequirement> requirements,
        @Size(max = 25) List<@Valid @NotNull Keyword> keywords,
        @NotNull @Size(max = 40) List<@Valid @NotNull Coverage> coverageBefore,
        @NotNull @Size(max = 60) List<@Valid @NotNull Edit> edits,
        @NotNull @Size(max = 20) List<@Valid @NotNull Reorder> reorders,
        @NotNull @Size(max = 40) List<@Valid @NotNull GapSuggestion> gaps) {

    public PowerRewriteOutput rewrite() {
        return new PowerRewriteOutput(coverageBefore, edits, reorders, gaps);
    }
}
