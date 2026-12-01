package com.cvfit.service;

import com.cvfit.dto.IntroOptions;
import java.util.HashMap;
import java.util.Map;

/** Human-readable intro option values for prompt placeholders. */
final class PromptVars {

    private PromptVars() {
    }

    static Map<String, String> introOptions(IntroOptions o) {
        Map<String, String> vars = new HashMap<>();
        vars.put("language", switch (o.language()) {
            case EN -> "English";
            case AR -> "Arabic (Modern Standard Arabic)";
        });
        vars.put("tone", o.tone().name().toLowerCase());
        vars.put("lines", String.valueOf(o.lines()));
        vars.put("format", switch (o.format()) {
            case EMAIL_OPENER -> "email opener to a recruiter";
            case LINKEDIN_MESSAGE -> "LinkedIn message to a recruiter";
            case COVER_NOTE -> "short cover note";
        });
        return vars;
    }
}
