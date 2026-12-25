package com.cvfit.live;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.IntroFormat;
import com.cvfit.dto.IntroLanguage;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.IntroRequest;
import com.cvfit.dto.Tone;
import com.cvfit.service.AnalysisService;
import com.cvfit.service.IntroService;
import com.cvfit.support.Fixtures;
import com.cvfit.support.FixtureFactory;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Live AI smoke & benchmark (T090). Excluded from the default build; run manually with:
 * {@code ANTHROPIC_API_KEY=... mvn test -Dgroups=live-ai -Dtest.excludedGroups=none -Dtest=LiveAiBenchmarkTest}
 * Costs real API calls (~80 requests with default settings). Output goes to stdout.
 */
@Tag("live-ai")
@EnabledIfEnvironmentVariable(named = "ANTHROPIC_API_KEY", matches = ".+")
@SpringBootTest(properties = {"cvfit.rate.analyses-per-hour=100000", "cvfit.rate.intros-per-hour=100000",
        // Live runs use the real options from the environment, not the deterministic test defaults
        "cvfit.options.default-option=${CVFIT_OPTIONS_DEFAULT:claude}"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class LiveAiBenchmarkTest {

    @org.junit.jupiter.api.extension.RegisterExtension
    final com.cvfit.support.UserKey userKey = new com.cvfit.support.UserKey(System.getenv("ANTHROPIC_API_KEY"));

    static final int PERF_RUNS = Integer.getInteger("cvfit.bench.runs", 20);
    static final int STABILITY_REPEATS = 5;

    @Autowired AnalysisService analysis;
    @Autowired com.cvfit.options.OptionCatalog catalog;
    @Autowired IntroService intro;

    @Test
    @Order(1)
    void smoke() {
        AnalysisResult r = analysis.analyze(catalog.defaultOption(), FixtureFactory.cvValidPdf(), Fixtures.text("jd-backend-dev.txt"), null);
        assertThat(r.overallScore()).isBetween(0, 100);
        assertThat(r.breakdown()).hasSize(4);
        String cv = FixtureFactory.cvText();
        System.out.printf("SMOKE overall=%d matched=%d gaps=%d%n", r.overallScore(), r.matched().size(), r.gaps().size());
        // Every returned match was verified server-side; double-check against the source text
        r.matched().forEach(m -> assertThat(normalize(cv)).contains(normalize(m.cvEvidence())));
    }

    @Test
    @Order(2)
    void performance() {
        List<Long> analysisMs = new ArrayList<>();
        List<Long> introMs = new ArrayList<>();
        AnalysisResult last = null;
        for (int i = 0; i < PERF_RUNS; i++) {
            long t = System.nanoTime();
            last = analysis.analyze(catalog.defaultOption(), FixtureFactory.cvValidPdf(), Fixtures.text("jd-backend-dev.txt"), null);
            analysisMs.add((System.nanoTime() - t) / 1_000_000);
        }
        IntroRequest req = new IntroRequest(last.candidateProfile(), last.jobProfile(),
                new IntroOptions(Tone.FRIENDLY, 2, IntroLanguage.AR, IntroFormat.LINKEDIN_MESSAGE));
        for (int i = 0; i < PERF_RUNS; i++) {
            long t = System.nanoTime();
            intro.regenerate(catalog.defaultOption(), req);
            introMs.add((System.nanoTime() - t) / 1_000_000);
        }
        long p90a = p90(analysisMs);
        long p90i = p90(introMs);
        System.out.printf("| Metric | Runs | p90 (ms) | Target (ms) | Pass |%n|---|---|---|---|---|%n");
        System.out.printf("| Analysis (SC-001) | %d | %d | 30000 | %s |%n", PERF_RUNS, p90a, p90a < 30_000);
        System.out.printf("| Intro regenerate (SC-002) | %d | %d | 10000 | %s |%n", PERF_RUNS, p90i, p90i < 10_000);
    }

    @Test
    @Order(3)
    void stability() {
        List<byte[]> cvs = List.of(FixtureFactory.cvValidPdf(), FixtureFactory.cvValidDocx(), FixtureFactory.cvValidPdf());
        List<String> jds = List.of(Fixtures.text("jd-backend-dev.txt"), Fixtures.text("jd-requires-missing-skill.txt"),
                Fixtures.text("jd-arabic.txt"));
        int stablePairs = 0;
        System.out.printf("| Pair | Scores | Spread | Within 10 |%n|---|---|---|---|%n");
        for (int p = 0; p < cvs.size(); p++) {
            List<Integer> scores = new ArrayList<>();
            for (int i = 0; i < STABILITY_REPEATS; i++) {
                scores.add(analysis.analyze(catalog.defaultOption(), cvs.get(p), jds.get(p), null).overallScore());
            }
            int spread = Collections.max(scores) - Collections.min(scores);
            boolean ok = spread <= 10;
            stablePairs += ok ? 1 : 0;
            System.out.printf("| %d | %s | %d | %s |%n", p + 1, scores, spread, ok);
        }
        System.out.printf("Stability (SC-008): %d of %d pairs within 10 points%n", stablePairs, cvs.size());
        assertThat((double) stablePairs / cvs.size()).isGreaterThanOrEqualTo(0.9);
    }

    private static long p90(List<Long> values) {
        List<Long> sorted = values.stream().sorted().toList();
        return sorted.get((int) Math.ceil(0.9 * sorted.size()) - 1);
    }

    private static String normalize(String s) {
        return com.cvfit.scoring.TextNormalizer.normalize(s);
    }
}
