package com.cvfit.options;

import com.cvfit.config.CvfitProperties;
import com.cvfit.config.GeminiProperties;
import com.cvfit.config.OptionsProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Operator-enabled analysis options and their user-facing metadata (FR-001–FR-004, research R2).
 * A server option whose provider is not configured (e.g., no API key) is treated as disabled.
 */
@Component
public class OptionCatalog {

    private static final Logger log = LoggerFactory.getLogger(OptionCatalog.class);

    /** Static, user-facing description of an option. */
    public record Meta(AnalysisOptionId id, String name, String description, String recipient,
                       boolean requiresTrainingConsent) {
    }

    private final List<AnalysisOptionId> enabled;
    private final AnalysisOptionId defaultOption;
    private final boolean geminiTrainingUse;

    public OptionCatalog(OptionsProperties options, CvfitProperties cvfit, GeminiProperties gemini,
                         @org.springframework.beans.factory.annotation.Value("${cvfit.ai.provider:}") String legacyProvider) {
        this.geminiTrainingUse = gemini.trainingUse();
        Set<AnalysisOptionId> ids = new LinkedHashSet<>();
        for (String key : options.enabled() == null ? List.<String>of() : options.enabled()) {
            Optional<AnalysisOptionId> id = AnalysisOptionId.fromConfigKey(key);
            if (id.isEmpty()) {
                log.warn("Ignoring unknown analysis option in configuration: {}", key);
                continue;
            }
            if (id.get() == AnalysisOptionId.CLAUDE && isBlank(cvfit.ai().apiKey())) {
                log.warn("Option 'claude' disabled: ANTHROPIC_API_KEY is not set");
                continue;
            }
            if (id.get() == AnalysisOptionId.GEMINI && isBlank(gemini.apiKey())) {
                log.warn("Option 'gemini' disabled: GEMINI_API_KEY is not set");
                continue;
            }
            ids.add(id.get());
        }
        this.enabled = List.copyOf(ids);
        this.defaultOption = resolveDefault(options.defaultOption(), legacyProvider);
        log.info("Analysis options enabled: {} (default {})", enabled, defaultOption);
    }

    private AnalysisOptionId resolveDefault(String configured, String legacyProvider) {
        Optional<AnalysisOptionId> fromConfig = AnalysisOptionId.fromConfigKey(configured);
        if (fromConfig.isPresent() && enabled.contains(fromConfig.get())) {
            return fromConfig.get();
        }
        if (legacyProvider != null && !legacyProvider.isBlank()) {
            AnalysisOptionId legacy = "ollama".equalsIgnoreCase(legacyProvider.strip())
                    ? AnalysisOptionId.LOCAL : AnalysisOptionId.fromConfigKey(legacyProvider).orElse(null);
            if (legacy != null && enabled.contains(legacy)) {
                return legacy;
            }
        }
        return enabled.isEmpty() ? null : enabled.get(0);
    }

    public List<AnalysisOptionId> enabled() {
        return enabled;
    }

    /** Operator default (may be unavailable at the moment; see AvailabilityService). */
    public AnalysisOptionId defaultOption() {
        return defaultOption;
    }

    /** Returns the option if enabled, otherwise throws OPTION_NOT_ENABLED. */
    public AnalysisOptionId require(AnalysisOptionId id) {
        if (id == null || !enabled.contains(id)) {
            throw new CvfitException(ErrorCode.OPTION_NOT_ENABLED);
        }
        return id;
    }

    /** Resolves an API value (null/blank = default) to an enabled option of the given kind. */
    public AnalysisOptionId resolve(String apiValue, AnalysisOptionId.Kind kind) {
        AnalysisOptionId id = apiValue == null || apiValue.isBlank()
                ? defaultForKind(kind)
                : AnalysisOptionId.fromApi(apiValue).orElseThrow(() -> new CvfitException(ErrorCode.OPTION_NOT_ENABLED));
        require(id);
        if (id.kind() != kind) {
            throw new CvfitException(ErrorCode.OPTION_NOT_ENABLED);
        }
        return id;
    }

    private AnalysisOptionId defaultForKind(AnalysisOptionId.Kind kind) {
        if (defaultOption != null && defaultOption.kind() == kind) {
            return defaultOption;
        }
        return enabled.stream().filter(o -> o.kind() == kind).findFirst()
                .orElseThrow(() -> new CvfitException(ErrorCode.OPTION_NOT_ENABLED));
    }

    public boolean requiresTrainingConsent(AnalysisOptionId id) {
        return id == AnalysisOptionId.GEMINI && geminiTrainingUse;
    }

    /** FR-008: rejects the request when the option needs the extra training-use consent and it is missing. */
    public void checkTrainingConsent(AnalysisOptionId id, boolean consentGiven) {
        if (requiresTrainingConsent(id) && !consentGiven) {
            throw new CvfitException(ErrorCode.TRAINING_CONSENT_REQUIRED).withOption(id.name());
        }
    }

    public Meta meta(AnalysisOptionId id) {
        return switch (id) {
            case CLAUDE -> new Meta(id, "Claude",
                    "Anthropic's Claude analyzes your CV. Fast and accurate.", "Anthropic (Claude)", false);
            case LOCAL -> new Meta(id, "Local model",
                    "A model running on the CVFit server analyzes your CV; it is not sent to an outside AI. May be slower.",
                    "the CVFit server (local model)", false);
            case GEMINI -> new Meta(id, "Google Gemini",
                    requiresTrainingConsent(id)
                            ? "Google's Gemini analyzes your CV. Free tier: Google may use the content to improve its products."
                            : "Google's Gemini analyzes your CV.",
                    "Google (Gemini)", requiresTrainingConsent(id));
            case MANUAL -> new Meta(id, "Use your own AI",
                    "Copy a ready-made prompt into any AI chat you use, then paste its answer back. Free.",
                    "your own AI service (you send it yourself)", false);
            case OPEN_IN_CLAUDE -> new Meta(id, "Open in Claude",
                    "Open the prompt in Claude on your own plan, then paste the answer back.",
                    "Claude on your own account (you send it yourself)", false);
        };
    }

    public List<Meta> enabledMeta() {
        List<Meta> list = new ArrayList<>();
        enabled.forEach(id -> list.add(meta(id)));
        return list;
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
