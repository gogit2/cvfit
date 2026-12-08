package com.cvfit.integration;

import static com.cvfit.integration.AnalysisControllerIT.JD;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.manual.ManualService;
import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.Fixtures;
import com.cvfit.support.LogCapture;
import com.cvfit.support.TestAiConfig;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

/** US2 / US3: stateless copy-paste flow (spec 002, contracts/manual-answer.md). */
@SpringBootTest(properties = {"cvfit.rate.manual-per-hour=1000"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class ManualControllerIT {

    @RegisterExtension
    final LogCapture logs = new LogCapture();

    @Autowired MockMvc mvc;
    @Autowired FakeAiClient ai;
    @Autowired ObjectMapper mapper;
    @Autowired RateLimitFilter rateLimit;

    @BeforeEach
    void reset() {
        ai.reset();
        rateLimit.reset();
    }

    private MockMultipartHttpServletRequestBuilder promptRequest(byte[] cv, String option) {
        MockMultipartHttpServletRequestBuilder b = multipart("/api/v1/manual-prompts");
        if (cv != null) {
            b.file(new MockMultipartFile("cvFile", "cv.pdf", "application/pdf", cv));
        }
        b.param("jobDescription", JD).param("consent", "true");
        if (option != null) {
            b.param("option", option);
        }
        return b;
    }

    private JsonNode buildPrompt(byte[] cv) throws Exception {
        String body = mvc.perform(promptRequest(cv, "MANUAL")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return mapper.readTree(body);
    }

    private ResultActions analyze(String cvText, String answer) throws Exception {
        ObjectNode body = mapper.createObjectNode();
        body.put("option", "MANUAL");
        body.put("cvText", cvText);
        body.set("introOptions", mapper.readTree("{\"lines\":4}"));
        body.put("answer", answer);
        return mvc.perform(post("/api/v1/manual-analyses").contentType(MediaType.APPLICATION_JSON).content(body.toString()));
    }

    @Test
    void promptContainsRedactedCvAndJobAndNoAiIsCalled() throws Exception {
        JsonNode p = buildPrompt(FixtureFactory.cvWithContactsPdf());
        String prompt = p.get("prompt").asText();
        assertThat(prompt).contains("<cv>", "<job>", "Strong Spring Boot skills", "EXACTLY",
                "[email removed]", "[phone removed]", "[link removed]", "Built REST APIs with Spring Boot");
        assertThat(prompt).doesNotContain(FixtureFactory.CONTACT_EMAIL, FixtureFactory.CONTACT_PHONE,
                FixtureFactory.CONTACT_LINK, "{{");
        assertThat(p.get("cvText").asText()).doesNotContain(FixtureFactory.CONTACT_EMAIL);
        assertThat(p.get("promptChars").asInt()).isEqualTo(prompt.length());
        assertThat(p.get("claudeWebUrl").asText()).isEqualTo("https://claude.ai/new");
        assertThat(ai.received()).isEmpty();
    }

    @Test
    void desktopUrlPrefillsOnlyShortPrompts() throws Exception {
        JsonNode p = buildPrompt(FixtureFactory.cvValidPdf());
        String prompt = p.get("prompt").asText();
        String url = p.get("claudeDesktopUrl").asText();
        if (prompt.length() <= ManualService.DESKTOP_PREFILL_MAX_CHARS) {
            assertThat(url).startsWith("claude://claude.ai/new?q=");
            assertThat(URLDecoder.decode(url.substring(url.indexOf("q=") + 2), StandardCharsets.UTF_8)).isEqualTo(prompt);
        } else {
            assertThat(url).isEqualTo("claude://claude.ai/new");
        }
        String longJd = (JD + "\n").repeat(60);
        String body = mvc.perform(multipart("/api/v1/manual-prompts")
                        .file(new MockMultipartFile("cvFile", "cv.pdf", "application/pdf", FixtureFactory.cvValidPdf()))
                        .param("jobDescription", longJd.substring(0, 14_000)).param("consent", "true")
                        .param("option", "OPEN_IN_CLAUDE"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(mapper.readTree(body).get("claudeDesktopUrl").asText()).isEqualTo("claude://claude.ai/new");
    }

    @Test
    void sameInputErrorsAsAnalyses() throws Exception {
        mvc.perform(multipart("/api/v1/manual-prompts")
                        .file(new MockMultipartFile("cvFile", "cv.pdf", "application/pdf", FixtureFactory.cvValidPdf()))
                        .param("jobDescription", JD).param("option", "MANUAL"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CONSENT_REQUIRED"));
        mvc.perform(promptRequest(null, "MANUAL")).andExpect(jsonPath("$.code").value("CV_FILE_MISSING"));
        mvc.perform(promptRequest(FixtureFactory.cvScannedPdf(), "MANUAL")).andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("EMPTY_CV_TEXT"));
        mvc.perform(promptRequest(FixtureFactory.cvValidPdf(), "CLAUDE"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
    }

    @Test
    void validAnswerGivesNormalResults() throws Exception {
        String cvText = buildPrompt(FixtureFactory.cvValidPdf()).get("cvText").asText();
        analyze(cvText, Fixtures.text("manual/answer-in-fences.txt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallScore").value(84))
                .andExpect(jsonPath("$.option").value("MANUAL"))
                .andExpect(jsonPath("$.unverifiedCitations").value(0))
                .andExpect(jsonPath("$.intro.text").isNotEmpty());
        assertThat(ai.received()).isEmpty();
        logs.assertNotContains("Built REST APIs with Spring Boot", "Backend developer with 6 years");
    }

    @Test
    void fabricatedEvidenceBecomesGapAndIsCounted() throws Exception {
        String cvText = buildPrompt(FixtureFactory.cvValidPdf()).get("cvText").asText();
        analyze(cvText, Fixtures.text("manual/answer-fabricated-evidence.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unverifiedCitations").value(1))
                .andExpect(jsonPath("$.gaps[?(@.requirementId == 'R3')]").exists())
                .andExpect(jsonPath("$.capApplied").value(true));
    }

    @Test
    void scoresInAnswerAreIgnored() throws Exception {
        String cvText = buildPrompt(FixtureFactory.cvValidPdf()).get("cvText").asText();
        analyze(cvText, Fixtures.text("manual/answer-extra-score-field.json"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.overallScore").value(84));
    }

    @Test
    void invalidAnswersGiveSpecificErrors() throws Exception {
        String cvText = buildPrompt(FixtureFactory.cvValidPdf()).get("cvText").asText();
        analyze(cvText, "").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MANUAL_ANSWER_EMPTY"));
        analyze(cvText, "x".repeat(100_001)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MANUAL_ANSWER_TOO_LONG"));
        analyze(cvText, Fixtures.text("manual/answer-prose-only.txt")).andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("MANUAL_ANSWER_INVALID"))
                .andExpect(jsonPath("$.reason").value("NOT_JSON"))
                .andExpect(jsonPath("$.overallScore").doesNotExist());
        analyze("too short", Fixtures.text("manual/answer-valid.json")).andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("EMPTY_CV_TEXT"));
    }

    @Test
    void manualIntroRoundTrip() throws Exception {
        ObjectNode ex = (ObjectNode) mapper.readTree(Fixtures.text("ai/extract-valid.json"));
        ObjectNode req = mapper.createObjectNode();
        req.set("candidateProfile", ex.get("candidateProfile"));
        req.set("jobProfile", ex.get("jobProfile"));
        req.set("options", mapper.readTree("{\"lines\":2,\"language\":\"AR\"}"));
        mvc.perform(post("/api/v1/manual-prompts/intro").contentType(MediaType.APPLICATION_JSON).content(req.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.prompt").value(org.hamcrest.Matchers.containsString("Arabic")));
        ObjectNode ans = mapper.createObjectNode();
        ans.put("answer", Fixtures.text("manual/intro-answer-valid.txt"));
        ans.set("options", mapper.readTree("{\"lines\":2}"));
        mvc.perform(post("/api/v1/manual-intros").contentType(MediaType.APPLICATION_JSON).content(ans.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.options.lines").value(2));
        assertThat(ai.received()).isEmpty();
    }
}
