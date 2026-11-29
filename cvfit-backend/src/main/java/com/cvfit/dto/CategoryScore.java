package com.cvfit.dto;

import java.util.List;

/** Score for one category; {@code score} is null when the category is not assessed (FR-006). */
public record CategoryScore(ScoreCategory category, Integer score, double weight, boolean assessed,
                            List<String> reasons) {
}
