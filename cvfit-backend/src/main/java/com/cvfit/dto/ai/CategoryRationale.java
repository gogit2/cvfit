package com.cvfit.dto.ai;

import com.cvfit.dto.ScoreCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CategoryRationale(
        @NotNull ScoreCategory category,
        @NotNull @Size(min = 1, max = 2) List<@NotBlank @Size(max = 200) String> reasons) {
}
