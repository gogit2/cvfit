package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.CvfitProperties;
import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.IntroFormat;
import com.cvfit.dto.IntroLanguage;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.SuggestionType;
import com.cvfit.dto.Tone;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.extraction.CvTextExtractor;
import com.cvfit.extraction.DocxTextExtractor;
import com.cvfit.extraction.FileTypeDetector;
import com.cvfit.extraction.PdfTextExtractor;
import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.scoring.KeywordMatcher;
import com.cvfit.scoring.ScoringService;
import com.cvfit.service.AnalysisService;
import com.cvfit.service.IntroValidator;
import com.cvfit.service.JobDescriptionValidator;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.Fixtures;
import com.cvfit.support.FixtureFactory;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AnalysisServiceTest {

    @org.junit.jupiter.api.extension.RegisterExtension
    final com.cvfit.support.UserKey userKey = new com.cvfit.support.UserKey();


    private static final String JD = Fixtures.text("jd-backend-dev.txt");
    private FakeAiClient ai;
    private AnalysisService service;

    @BeforeEach
    void setUp() {
        ai = new FakeAiClient();
        CvfitProperties props = new CvfitProperties(new CvfitProperties.Ai("m", "http://x", 5, 2),
                List.of(), List.of(), new CvfitProperties.Rate(10, 30, 30));
        StructuredAiCaller caller = new StructuredAiCaller(
                Validation.buildDefaultValidatorFactory().getValidator(), props);
        IntroValidator iv = new IntroValidator();
        service = new AnalysisService(new JobDescriptionValidator(),
                new CvTextExtractor(new FileTypeDetector(), new PdfTextExtractor(), new DocxTextExtractor()),
                new com.cvfit.privacy.ContactRedactor(), new PromptLoader(), caller,
                new com.cvfit.support.FakeRegistry(ai), new com.cvfit.service.MatchValidator(iv),
                new com.cvfit.service.ResultAssembler(new EvidenceVerifier(), new KeywordMatcher(), new ScoringService(), iv),
                new ObjectMapper());
    }

    @Test
    void happyPathBuildsFullResult() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-valid.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null);

        assertThat(r.overallScore()).isEqualTo(84);
        assertThat(r.capApplied()).isFalse();
        assertThat(r.breakdown()).hasSize(4);
        assertThat(r.matched()).extracting(m -> m.requirementId()).containsExactly("R1", "R2", "R3", "R5");
        assertThat(r.gaps()).extracting(g -> g.requirementId()).containsExactly("R4");
        assertThat(r.missingKeywords()).containsExactly("Kubernetes", "microservices");
        assertThat(r.intro().options()).isEqualTo(IntroOptions.DEFAULT);
        assertThat(r.intro().text().lines()).hasSize(4);
        assertThat(r.candidateProfile()).isNotNull();
        assertThat(r.jobProfile().requirements()).hasSize(5);
        // ADD_IF_TRUE for a verified MET requirement (R2) is dropped; the one for the R4 gap is kept
        assertThat(r.suggestions()).extracting(s -> s.type() + ":" + s.relatedRequirementId())
                .containsExactly("REORDER:R2", "ADD_IF_TRUE:R4");
    }

    @Test
    void everyMatchedEvidenceAppearsInCv() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-valid.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidDocx(), JD, null);
        String cv = FixtureFactory.cvText();
        r.matched().forEach(m -> assertThat(cv.replace("\n", " ")).contains(m.cvEvidence().replaceAll("\\.$", "")));
    }

    @Test
    void unverifiableEvidenceBecomesGapAndCaps() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-unverifiable-evidence.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null);
        assertThat(r.matched()).extracting(m -> m.requirementId()).doesNotContain("R3");
        assertThat(r.gaps()).anySatisfy(g -> {
            assertThat(g.requirementId()).isEqualTo("R3");
            assertThat(g.note()).contains("could not be found");
        });
        assertThat(r.capApplied()).isTrue();
        assertThat(r.overallScore()).isLessThanOrEqualTo(75);
    }

    @Test
    void mustGapCapsScore() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-must-gap.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null);
        assertThat(r.capApplied()).isTrue();
        assertThat(r.capReason()).contains("Strong Spring Boot skills");
        assertThat(r.overallScore()).isLessThanOrEqualTo(75);
    }

    @Test
    void unknownRequirementIdIsRetried() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-unknown-requirement.json", "ai/match-valid.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null);
        assertThat(r.overallScore()).isEqualTo(84);
        assertThat(ai.received("match-v1")).hasSize(2);
        assertThat(ai.received("match-v1").get(1).user()).contains("unknown requirementId");
    }

    @Test
    void missingAssessmentFailsAfterRetries() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-missing-assessment.json",
                        "ai/match-missing-assessment.json", "ai/match-missing-assessment.json");
        assertThatThrownBy(() -> service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_INVALID_OUTPUT);
    }

    @Test
    void wrongIntroLineCountIsRetried() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-wrong-intro-lines.json", "ai/match-valid.json");
        assertThat(service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null).intro().text().lines()).hasSize(4);
    }

    @Test
    void aiFailurePropagatesWithoutPartialResult() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .fail("match-v1", new CvfitException(ErrorCode.AI_UNAVAILABLE));
        assertThatThrownBy(() -> service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
    }

    @Test
    void matchPromptGetsProfilesNotRawCvText() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-valid.json");
        service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null);
        String matchUser = ai.received("match-v1").get(0).user();
        assertThat(matchUser).contains("<candidateProfile>", "\"skills\"").doesNotContain(FixtureFactory.CV_CANARY);
        assertThat(ai.received("extract-v1").get(0).user()).contains("<cv>", FixtureFactory.CV_CANARY);
    }

    @Test
    void introOptionsPassedIntoMatchPrompt() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-valid.json");
        IntroOptions opts = new IntroOptions(Tone.CONFIDENT, 4, IntroLanguage.AR, IntroFormat.LINKEDIN_MESSAGE);
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, opts);
        String system = ai.received("match-v1").get(0).system();
        assertThat(system).contains("Arabic", "confident", "LinkedIn message", "EXACTLY 4 lines");
        assertThat(r.intro().options()).isEqualTo(opts);
    }

    @Test
    void mixedLanguageKeywordsMatchViaVariants() {
        ai.respondWithFixture("extract-v1", "ai/extract-arabic.json")
                .respondWithFixture("match-v1", "ai/match-valid.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), Fixtures.text("jd-arabic.txt"), null);
        var keywords = r.breakdown().stream().filter(c -> c.category().name().equals("KEYWORDS")).findFirst().orElseThrow();
        assertThat(keywords.score()).isEqualTo(67);
        assertThat(r.missingKeywords()).containsExactly("كوبرنيتس");
    }

    @Test
    void invalidJobDescriptionStopsBeforeAi() {
        assertThatThrownBy(() -> service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), "short", null))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.JOB_DESCRIPTION_TOO_SHORT);
        assertThat(ai.received()).isEmpty();
    }

    @Test
    void statusesPreserved() {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-valid.json");
        AnalysisResult r = service.analyze(com.cvfit.options.AnalysisOptionId.CLAUDE, FixtureFactory.cvValidPdf(), JD, null);
        assertThat(r.matched()).allSatisfy(m -> assertThat(m.status()).isIn(AssessmentStatus.MET, AssessmentStatus.PARTIAL));
        assertThat(r.suggestions()).noneMatch(s -> s.type() == SuggestionType.ADD_IF_TRUE && "R2".equals(s.relatedRequirementId()));
    }
}
