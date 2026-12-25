package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.CvfitProperties;
import com.cvfit.dto.IntroFormat;
import com.cvfit.dto.IntroLanguage;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.IntroParagraph;
import com.cvfit.dto.IntroRequest;
import com.cvfit.dto.Tone;
import com.cvfit.dto.ai.ExtractionOutput;
import com.cvfit.service.IntroService;
import com.cvfit.service.IntroValidator;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.Fixtures;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class IntroServiceTest {

    @org.junit.jupiter.api.extension.RegisterExtension
    final com.cvfit.support.UserKey userKey = new com.cvfit.support.UserKey();


    private FakeAiClient ai;
    private IntroService service;
    private IntroRequest request;

    @BeforeEach
    void setUp() throws Exception {
        ai = new FakeAiClient();
        CvfitProperties props = new CvfitProperties(new CvfitProperties.Ai("m", "http://x", 5, 2),
                List.of(), List.of(), new CvfitProperties.Rate(10, 30, 30));
        ObjectMapper mapper = new ObjectMapper();
        service = new IntroService(new PromptLoader(), new StructuredAiCaller(
                Validation.buildDefaultValidatorFactory().getValidator(), props),
                new com.cvfit.support.FakeRegistry(ai), new IntroValidator(), mapper);
        ExtractionOutput ex = mapper.readValue(Fixtures.text("ai/extract-valid.json"), ExtractionOutput.class);
        request = new IntroRequest(ex.candidateProfile(), ex.jobProfile(),
                new IntroOptions(Tone.FRIENDLY, 2, IntroLanguage.AR, IntroFormat.LINKEDIN_MESSAGE));
    }

    @Test
    void usesIntroPromptAtHigherTemperatureWithOptions() {
        ai.respondWithFixture("intro-v1", "ai/intro-arabic-2-lines.json");
        IntroParagraph p = service.regenerate(com.cvfit.options.AnalysisOptionId.CLAUDE, request);
        assertThat(p.text().lines()).hasSize(2);
        assertThat(p.options()).isEqualTo(request.options());
        var prompt = ai.received("intro-v1").get(0);
        assertThat(prompt.temperature()).isEqualTo(0.7);
        assertThat(prompt.system()).contains("Arabic", "friendly", "LinkedIn message", "EXACTLY 2 lines");
        assertThat(prompt.user()).contains("<candidateProfile>", "\"skills\"", "<jobProfile>", "\"requirements\"");
    }

    @Test
    void wrongLineCountIsRetried() {
        ai.respondWithFixture("intro-v1", "ai/intro-3-lines.json", "ai/intro-2-lines.json");
        assertThat(service.regenerate(com.cvfit.options.AnalysisOptionId.CLAUDE, request).text().lines()).hasSize(2);
        assertThat(ai.received("intro-v1")).hasSize(2);
    }
}
