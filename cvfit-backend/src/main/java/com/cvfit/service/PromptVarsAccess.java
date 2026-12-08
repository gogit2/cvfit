package com.cvfit.service;

import com.cvfit.dto.IntroOptions;
import java.util.Map;

/** Public access to the intro-option prompt variables for other packages (e.g., manual mode). */
public final class PromptVarsAccess {

    private PromptVarsAccess() {
    }

    public static Map<String, String> introOptions(IntroOptions options) {
        return PromptVars.introOptions(options);
    }
}
