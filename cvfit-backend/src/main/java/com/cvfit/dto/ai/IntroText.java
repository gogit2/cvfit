package com.cvfit.dto.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** AI intro output; line count is checked separately by IntroValidator. */
public record IntroText(@NotBlank @Size(max = 900) String text) {
}
