package com.cvfit.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record IntroParagraph(@NotNull @Size(max = 900) String text, @NotNull IntroOptions options) {
}
