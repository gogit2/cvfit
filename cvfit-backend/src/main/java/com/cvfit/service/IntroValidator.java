package com.cvfit.service;

import com.cvfit.dto.IntroOptions;
import org.springframework.stereotype.Component;

/** Checks intro text: non-empty, at most 900 characters, exactly {@code options.lines} lines. */
@Component
public class IntroValidator {

    public static final int MAX_CHARS = 900;

    /** @return null when valid, otherwise a short violation category (no content) */
    public String violation(String text, IntroOptions options) {
        if (text == null || text.isBlank()) {
            return "intro text is empty";
        }
        if (text.length() > MAX_CHARS) {
            return "intro text exceeds " + MAX_CHARS + " characters";
        }
        long lines = text.strip().lines().filter(l -> !l.isBlank()).count();
        if (lines != options.lines()) {
            return "intro must have exactly " + options.lines() + " lines separated by newlines, got " + lines;
        }
        return null;
    }

    /** Normalizes line breaks and drops blank lines. */
    public String clean(String text) {
        return String.join("\n", text.strip().lines().map(String::strip).filter(l -> !l.isEmpty()).toList());
    }
}
