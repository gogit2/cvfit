package com.cvfit.dto;

/** Response of POST /api/v1/manual-prompts; {@code cvText} is held only by the user's page (FR-021). */
public record ManualPrompt(String prompt, String cvText, IntroOptions introOptions, String claudeDesktopUrl,
                           String claudeWebUrl, int promptChars) {
}
