package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.config.CvfitProperties;
import com.cvfit.config.GeminiProperties;
import com.cvfit.config.OptionsProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.options.OptionCatalog;
import java.util.List;
import org.junit.jupiter.api.Test;

class OptionCatalogTest {

    private static OptionCatalog catalog(List<String> enabled, String def, String claudeKey, String geminiKey,
                                         boolean trainingUse, String legacy) {
        return new OptionCatalog(new OptionsProperties(enabled, def),
                new CvfitProperties(new CvfitProperties.Ai("m", claudeKey, "http://x", 5, 2), List.of(), List.of(),
                        new CvfitProperties.Rate(10, 30, 30)),
                new GeminiProperties(geminiKey, "g", "http://g", 60, trainingUse), legacy);
    }

    @Test
    void parsesEnabledAndIgnoresUnknown() {
        OptionCatalog c = catalog(List.of("local", "bogus", "manual"), null, "", "", true, null);
        assertThat(c.enabled()).containsExactly(AnalysisOptionId.LOCAL, AnalysisOptionId.MANUAL);
    }

    @Test
    void providersWithoutKeysAreDisabled() {
        OptionCatalog c = catalog(List.of("claude", "gemini", "manual"), null, "", " ", true, null);
        assertThat(c.enabled()).containsExactly(AnalysisOptionId.MANUAL);
    }

    @Test
    void defaultResolutionOrder() {
        assertThat(catalog(List.of("claude", "local", "manual"), "local", "k", "", true, null).defaultOption())
                .isEqualTo(AnalysisOptionId.LOCAL);
        assertThat(catalog(List.of("claude", "local"), "", "k", "", true, "ollama").defaultOption())
                .isEqualTo(AnalysisOptionId.LOCAL);
        assertThat(catalog(List.of("claude", "local"), "gemini", "k", "", true, null).defaultOption())
                .isEqualTo(AnalysisOptionId.CLAUDE);
    }

    @Test
    void resolveEnforcesEnabledAndKind() {
        OptionCatalog c = catalog(List.of("claude", "manual"), "claude", "k", "", true, null);
        assertThat(c.resolve(null, AnalysisOptionId.Kind.SERVER)).isEqualTo(AnalysisOptionId.CLAUDE);
        assertThat(c.resolve(null, AnalysisOptionId.Kind.MANUAL)).isEqualTo(AnalysisOptionId.MANUAL);
        assertThat(c.resolve("claude", AnalysisOptionId.Kind.SERVER)).isEqualTo(AnalysisOptionId.CLAUDE);
        assertCode(() -> c.resolve("LOCAL", AnalysisOptionId.Kind.SERVER), ErrorCode.OPTION_NOT_ENABLED);
        assertCode(() -> c.resolve("MANUAL", AnalysisOptionId.Kind.SERVER), ErrorCode.OPTION_NOT_ENABLED);
        assertCode(() -> c.resolve("nonsense", AnalysisOptionId.Kind.SERVER), ErrorCode.OPTION_NOT_ENABLED);
    }

    @Test
    void geminiTrainingConsent() {
        OptionCatalog free = catalog(List.of("gemini"), null, "", "k", true, null);
        assertThat(free.requiresTrainingConsent(AnalysisOptionId.GEMINI)).isTrue();
        assertThat(free.meta(AnalysisOptionId.GEMINI).requiresTrainingConsent()).isTrue();
        assertCode(() -> free.checkTrainingConsent(AnalysisOptionId.GEMINI, false), ErrorCode.TRAINING_CONSENT_REQUIRED);
        free.checkTrainingConsent(AnalysisOptionId.GEMINI, true);
        OptionCatalog paid = catalog(List.of("gemini"), null, "", "k", false, null);
        paid.checkTrainingConsent(AnalysisOptionId.GEMINI, false);
        assertThat(paid.requiresTrainingConsent(AnalysisOptionId.GEMINI)).isFalse();
    }

    private static void assertCode(Runnable r, ErrorCode code) {
        assertThatThrownBy(r::run).isInstanceOf(CvfitException.class)
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(code);
    }
}
