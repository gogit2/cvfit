package com.cvfit.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.Fixtures;
import com.cvfit.support.LogCapture;
import com.cvfit.support.TestAiConfig;
import com.cvfit.support.TexFixtures;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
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

/** US3: Power my CV with your own AI (spec 004, research R8). No AI provider is ever called. */
@SpringBootTest(properties = {"cvfit.rate.manual-per-hour=1000"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class PowerManualControllerIT {

    static final String JD = TexFixtures.jd("backend-java.txt");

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

    static MockMultipartHttpServletRequestBuilder promptRequest(byte[] tex, String option) {
        MockMultipartHttpServletRequestBuilder b = multipart("/api/v1/power-manual-prompts");
        if (tex != null) {
            b.file(new MockMultipartFile("texFile", "cv.tex", "application/x-tex", tex));
        }
        b.param("jobDescription", JD).param("consent", "true");
        if (option != null) {
            b.param("option", option);
        }
        return b;
    }

    private ResultActions result(String option, String texSource, String answer) throws Exception {
        ObjectNode body = mapper.createObjectNode();
        body.put("option", option);
        body.put("texSource", texSource);
        body.put("answer", answer);
        return mvc.perform(post("/api/v1/power-manual-results").contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(body)));
    }

    @Test
    void buildsAPromptWithoutContactDetailsOrComments() throws Exception {
        String body = mvc.perform(promptRequest(TexFixtures.bytes("article-sample.tex"), "MANUAL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.webUrl").value("https://claude.ai/new"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode json = mapper.readTree(body);
        String prompt = json.path("prompt").asText();
        assertThat(prompt).contains("<segments>").contains("<job>").contains("\"requirements\"")
                .doesNotContain("jane.doe@example.com").doesNotContain("123 4567")
                .doesNotContain("linkedin.com").doesNotContain("secret note").doesNotContain("\\documentclass");
        assertThat(json.path("promptChars").asInt()).isEqualTo(prompt.length());
        assertThat(json.path("desktopUrl").asText()).startsWith("claude://claude.ai/new");
        assertThat(json.path("texSource").asText()).isEqualTo(TexFixtures.text("article-sample.tex"));
        assertThat(ai.received()).isEmpty();
    }

    @Test
    void validAnswerGivesTheSameReviewAsTheServerFlow() throws Exception {
        String tex = TexFixtures.text("article-sample.tex");
        result("OPEN_IN_CLAUDE", tex, "Here you go:\n```json\n" + Fixtures.text("power/manual-answer-valid.json")
                + "\n```\nGood luck!")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.option").value("OPEN_IN_CLAUDE"))
                .andExpect(jsonPath("$.changes.length()").value(4))
                .andExpect(jsonPath("$.requirements.length()").value(6))
                .andExpect(jsonPath("$.summary.droppedChanges").value(0));
        assertThat(ai.received()).isEmpty();
    }

    @Test
    void fabricatedEditsAreDropped() throws Exception {
        result("MANUAL", TexFixtures.text("article-sample.tex"), Fixtures.text("power/manual-answer-fabricated.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(1))
                .andExpect(jsonPath("$.summary.droppedChanges").value(6));
    }

    @Test
    void badAnswersAndSourcesAreRejected() throws Exception {
        String tex = TexFixtures.text("article-sample.tex");
        result("MANUAL", tex, "Sorry, I cannot help with that.").andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("MANUAL_ANSWER_INVALID"));
        result("MANUAL", tex, "{\"edits\": []}").andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("MANUAL_ANSWER_INVALID"));
        result("MANUAL", tex, "   ").andExpect(jsonPath("$.code").value("MANUAL_ANSWER_EMPTY"));
        result("MANUAL", tex, "x".repeat(100_001)).andExpect(jsonPath("$.code").value("MANUAL_ANSWER_TOO_LONG"));
        result("MANUAL", "just some plain text, not LaTeX at all", Fixtures.text("power/manual-answer-valid.json"))
                .andExpect(status().is(415)).andExpect(jsonPath("$.code").value("NOT_LATEX"));
        result("CLAUDE", tex, Fixtures.text("power/manual-answer-valid.json"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
    }

    @Test
    void promptErrors() throws Exception {
        mvc.perform(promptRequest(TexFixtures.bytes("article-sample.tex"), "CLAUDE"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
        mvc.perform(promptRequest(TexFixtures.bytes("article-sample.tex"), "LOCAL"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
        mvc.perform(promptRequest(FixtureFactory.cvValidPdf(), "MANUAL"))
                .andExpect(status().is(415)).andExpect(jsonPath("$.code").value("NOT_LATEX"));
        mvc.perform(promptRequest(null, "MANUAL"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CV_FILE_MISSING"));
        mvc.perform(promptRequest(TexFixtures.bytes("article-sample.tex"), "MANUAL").param("consent", "false"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("CONSENT_REQUIRED"));
    }

    @Test
    void logsHoldNoCvOrJobContent() throws Exception {
        mvc.perform(promptRequest(TexFixtures.bytes("article-sample.tex"), "MANUAL")).andExpect(status().isOk());
        result("MANUAL", TexFixtures.text("article-sample.tex"), Fixtures.text("power/manual-answer-valid.json"))
                .andExpect(status().isOk());
        logs.assertNotContains("jane.doe@example.com", "secret note", "payment services", JD.substring(0, 40));
    }
}
