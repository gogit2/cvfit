package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.power.guard.CvCorpus;
import com.cvfit.power.guard.FactGuard;
import com.cvfit.power.guard.FactGuard.Violation;
import com.cvfit.power.tex.Segment;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.support.TexFixtures;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class FactGuardTest {

    private final FactGuard guard = new FactGuard();
    private final TexDocument doc = TexFixtures.segmenter().segment(TexFixtures.text("article-sample.tex"));
    private final CvCorpus corpus = new CvCorpus(doc, new ContactRedactor());

    private Optional<Violation> check(String segmentId, String newText) {
        return guard.check(doc.segments().get(segmentId), newText, corpus);
    }

    @Test
    void jobWordingRewordIsAllowed() {
        assertThat(check("S11", "Improved API response times for payment services by caching reference data and tuning SQL queries."))
                .isEmpty();
    }

    @Test
    void inventedToolIsRejected() {
        assertThat(check("S11", "Improved API response times on Kubernetes by caching reference data."))
                .contains(Violation.NEW_TERM);
        assertThat(check("S11", "Improved API response times with CI/CD and caching."))
                .contains(Violation.NEW_TERM);
    }

    @Test
    void surfacingAToolFromElsewhereInTheCvIsAllowed() {
        assertThat(check("S16", "Java, Spring Boot, SQL, PostgreSQL, Docker, Git")).isEmpty();
    }

    @Test
    void inventedNumbersAndYearsAreRejected() {
        assertThat(check("S10", "Led a team of 10 engineers and introduced weekly design reviews.")).contains(Violation.NEW_NUMBER);
        assertThat(check("S10", "Since 2017 led a team of four engineers and introduced design reviews.")).contains(Violation.NEW_NUMBER);
        assertThat(check("S9", "Developed payment services in Java with Spring Boot, handling 50\\% of card traffic.")).isEmpty();
    }

    @Test
    void removingASkillIsRejected() {
        assertThat(check("S16", "Java, Spring Boot, SQL, PostgreSQL")).contains(Violation.SKILL_REMOVED);
    }

    @Test
    void lockedAndOverlongAreRejected() {
        assertThat(check("S7", "Lead Backend Architect, Acme Corp")).contains(Violation.LOCKED);
        assertThat(check("S11", "Improved API response times. ".repeat(10))).contains(Violation.LENGTH);
    }

    @Test
    void sentenceInitialCapitalsAreNotTerms() {
        assertThat(check("S5", "Backend developer with six years of experience building Java services for payments. "
                + "Owns features from design to production support.")).isEmpty();
    }

    @Test
    void segmentBasics() {
        assertThat(doc.segments().get("S7").lockReason()).isEqualTo(Segment.LockReason.SHORT_FACT);
        assertThat(corpus.redactedSegments()).doesNotContainKey("S1");
    }
}
