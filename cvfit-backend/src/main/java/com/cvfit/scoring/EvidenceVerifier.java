package com.cvfit.scoring;

import org.springframework.stereotype.Component;

/**
 * Verifies that AI-cited evidence really appears in the CV text (FR-009, Principle I):
 * normalized evidence must be a non-empty substring of the normalized CV text.
 */
@Component
public class EvidenceVerifier {

    public boolean isVerified(String evidence, String normalizedCvText) {
        String e = TextNormalizer.normalize(evidence);
        return !e.isEmpty() && normalizedCvText.contains(e);
    }
}
