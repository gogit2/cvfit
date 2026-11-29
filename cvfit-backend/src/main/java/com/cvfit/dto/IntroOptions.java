package com.cvfit.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;

/**
 * Intro paragraph options (FR-014). Missing values fall back to the defaults:
 * formal tone, 4 lines, English, email opener. {@code lines} must be 2 or 4.
 */
public record IntroOptions(Tone tone, Integer lines, IntroLanguage language, IntroFormat format) {

    public static final IntroOptions DEFAULT =
            new IntroOptions(Tone.FORMAL, 4, IntroLanguage.EN, IntroFormat.EMAIL_OPENER);

    public IntroOptions {
        tone = tone == null ? Tone.FORMAL : tone;
        lines = lines == null ? 4 : lines;
        language = language == null ? IntroLanguage.EN : language;
        format = format == null ? IntroFormat.EMAIL_OPENER : format;
    }

    @JsonIgnore
    @AssertTrue(message = "lines must be 2 or 4")
    public boolean isLinesValid() {
        return lines == 2 || lines == 4;
    }
}
