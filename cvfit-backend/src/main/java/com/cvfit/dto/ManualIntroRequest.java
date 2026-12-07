package com.cvfit.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/** Pasted intro answer ({@code answer} ≤ 20,000 chars, checked in the service). */
public record ManualIntroRequest(String answer, @Valid @NotNull IntroOptions options) {
}
