package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.scoring.TextNormalizer;
import org.junit.jupiter.api.Test;

class EvidenceVerifierTest {

    private final EvidenceVerifier verifier = new EvidenceVerifier();
    private final String cv = TextNormalizer.normalize("""
            Senior Backend Developer, Acme Corp
            Built REST APIs with Spring Boot
            serving 1M requests per day.
            مهندس برمجيات في شركة أكمي
            """);

    @Test
    void exactQuoteVerified() {
        assertThat(verifier.isVerified("Built REST APIs with Spring Boot", cv)).isTrue();
    }

    @Test
    void caseWhitespaceAndPunctuationDifferencesVerified() {
        assertThat(verifier.isVerified("built rest APIs with   spring boot serving 1M requests per day", cv)).isTrue();
    }

    @Test
    void arabicDiacriticsIgnored() {
        assertThat(verifier.isVerified("مُهَنْدِس برمجيات", cv)).isTrue();
    }

    @Test
    void inventedQuoteRejected() {
        assertThat(verifier.isVerified("Managed Kubernetes clusters at Acme Corp", cv)).isFalse();
    }

    @Test
    void emptyEvidenceRejected() {
        assertThat(verifier.isVerified("", cv)).isFalse();
        assertThat(verifier.isVerified(null, cv)).isFalse();
        assertThat(verifier.isVerified(" ... ", cv)).isFalse();
    }
}
