package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.CvfitProperties;
import com.cvfit.config.PowerProperties;
import com.cvfit.dto.power.PowerResult;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.power.PowerResultAssembler;
import com.cvfit.power.PowerService;
import com.cvfit.power.guard.ChangeVerifier;
import com.cvfit.power.guard.FactGuard;
import com.cvfit.power.tex.TexDetector;
import com.cvfit.power.tex.TexEscaper;
import com.cvfit.power.tex.TexSafetyChecker;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.service.JobDescriptionValidator;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.FakeRegistry;
import com.cvfit.support.TexFixtures;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PowerServiceTest {

    @org.junit.jupiter.api.extension.RegisterExtension
    final com.cvfit.support.UserKey userKey = new com.cvfit.support.UserKey();


    private static final String JD = TexFixtures.jd("backend-java.txt");
    private FakeAiClient ai;
    private PowerService service;

    @BeforeEach
    void setUp() {
        ai = new FakeAiClient();
        CvfitProperties props = new CvfitProperties(new CvfitProperties.Ai("m", "http://x", 5, 2),
                List.of(), List.of(), new CvfitProperties.Rate(10, 30, 30));
        StructuredAiCaller caller = new StructuredAiCaller(Validation.buildDefaultValidatorFactory().getValidator(), props);
        service = new PowerService(new JobDescriptionValidator(), new TexDetector(), TexFixtures.segmenter(),
                new ContactRedactor(), new PromptLoader(), caller, new FakeRegistry(ai),
                new ChangeVerifier(new EvidenceVerifier(), new FactGuard(), new TexEscaper(), new TexSafetyChecker()),
                new PowerResultAssembler(), new ObjectMapper(), new PowerProperties(90, 150));
    }

    @Test
    void twoStepsWithStructuredDataOnly() {
        ai.respondWithFixture("power-extract-v1", "power/extract-valid.json")
                .respondWithFixture("power-rewrite-v1", "power/rewrite-valid.json");
        PowerResult result = service.tailor(AnalysisOptionId.CLAUDE, TexFixtures.bytes("article-sample.tex"), JD);

        assertThat(result.option()).isEqualTo("CLAUDE");
        assertThat(result.changes()).hasSize(4);
        AiPrompt extract = ai.received("power-extract-v1").getFirst();
        AiPrompt rewrite = ai.received("power-rewrite-v1").getFirst();
        assertThat(extract.user()).contains("Kafka");
        assertThat(rewrite.user()).contains("\"id\":\"S9\"").contains("\"locked\":true").contains("\"kind\":\"SKILLS\"")
                .doesNotContain("\"id\":\"S1\"").doesNotContain("\\begin{itemize}");
        assertThat(rewrite.timeoutSeconds()).isEqualTo(90);
        assertThat(extract.timeoutSeconds()).isNull();
    }

    @Test
    void providerFailureCarriesTheOption() {
        ai.fail("power-extract-v1", new CvfitException(ErrorCode.AI_UNAVAILABLE));
        assertThatThrownBy(() -> service.tailor(AnalysisOptionId.LOCAL, TexFixtures.bytes("article-sample.tex"), JD))
                .isInstanceOfSatisfying(CvfitException.class, e -> {
                    assertThat(e.code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
                    assertThat(e.option()).isEqualTo("LOCAL");
                });
    }

    @Test
    void inputIsValidatedBeforeAnyAiCall() {
        assertThatThrownBy(() -> service.tailor(AnalysisOptionId.CLAUDE, TexFixtures.bytes("article-sample.tex"), "short"))
                .isInstanceOfSatisfying(CvfitException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.JOB_DESCRIPTION_TOO_SHORT));
        assertThat(ai.received()).isEmpty();
    }
}
