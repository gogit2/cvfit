package com.cvfit.dto.power;

/** Copy-paste prompt for the manual options; {@code texSource} is sent back with the answer. */
public record PowerManualPrompt(String prompt, String texSource, String desktopUrl, String webUrl, int promptChars) {
}
