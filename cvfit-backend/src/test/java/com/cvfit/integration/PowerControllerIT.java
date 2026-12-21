package com.cvfit.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.client.AiPrompt;
import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.LogCapture;
import com.cvfit.support.TestAiConfig;
import com.cvfit.support.TexFixtures;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

/** US1: POST /api/v1/power-cvs with a mocked AI (spec 004, contracts/openapi-delta.yaml). */
@SpringBootTest(properties = {"cvfit.rate.power-per-hour=1000", "cvfit.power.ai-timeout-seconds=77"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class PowerControllerIT {

    static final String JD = TexFixtures.jd("backend-java.txt");

    @RegisterExtension
    final LogCapture logs = new LogCapture();

    @Autowired MockMvc mvc;
    @Autowired FakeAiClient ai;
    @Autowired RateLimitFilter rateLimit;
    @Autowired ObjectMapper mapper;

    @BeforeEach
    void reset() {
        ai.reset();
        rateLimit.reset();
    }

    static MockMultipartHttpServletRequestBuilder request(byte[] tex, String jd, String consent) {
        MockMultipartHttpServletRequestBuilder b = multipart("/api/v1/power-cvs");
        if (tex != null) {
            b.file(new MockMultipartFile("texFile", "cv.tex", "application/x-tex", tex));
        }
        if (jd != null) {
            b.param("jobDescription", jd);
        }
        if (consent != null) {
            b.param("consent", consent);
        }
        return b;
    }

    private ResultActions run(String rewriteFixture) throws Exception {
        ai.respondWithFixture("power-extract-v1", "power/extract-valid.json");
        ai.respondWithFixture("power-rewrite-v1", rewriteFixture);
        return mvc.perform(request(TexFixtures.bytes("article-sample.tex"), JD, "true"));
    }

    @Test
    void tailorsTheCv() throws Exception {
        String body = run("power/rewrite-valid.json").andExpect(status().isOk())
                .andExpect(jsonPath("$.option").isNotEmpty())
                .andExpect(jsonPath("$.changes.length()").value(4))
                .andExpect(jsonPath("$.changes[0].segmentId").value("S9"))
                .andExpect(jsonPath("$.changes[3].type").value("REORDER"))
                .andExpect(jsonPath("$.requirements.length()").value(6))
                .andExpect(jsonPath("$.gaps[0].requirementId").value("R5"))
                .andExpect(jsonPath("$.summary.droppedChanges").value(0))
                .andExpect(jsonPath("$.document.pieces[0].kind").value("FIXED"))
                .andExpect(jsonPath("$.document.groups[0].separators.length()").value(2))
                .andReturn().getResponse().getContentAsString();

        // The document model rebuilds the original file exactly.
        assertThat(rebuild(mapper.readTree(body))).isEqualTo(TexFixtures.text("article-sample.tex"));
    }

    @Test
    void aiNeverSeesRawFileHeaderContactsOrComments() throws Exception {
        run("power/rewrite-valid.json").andExpect(status().isOk());
        AiPrompt extract = ai.received("power-extract-v1").getFirst();
        AiPrompt rewrite = ai.received("power-rewrite-v1").getFirst();
        assertThat(extract.user()).contains("Kafka").doesNotContain("Developed payment services");
        assertThat(rewrite.user()).contains("Developed payment services").contains("\"G1.3\"");
        for (AiPrompt p : java.util.List.of(extract, rewrite)) {
            assertThat(p.system() + p.user()).doesNotContain("jane.doe@example.com", "123 4567", "linkedin.com",
                    "Jane Doe", "secret note", "\\documentclass", "hyperref", "\\newcommand");
        }
        assertThat(rewrite.timeoutSeconds()).isEqualTo(77);
        logs.assertNotContains("Developed payment services", "jane.doe@example.com", "secret note", "Kafka");
    }

    @Test
    void fabricatedChangesAreDropped() throws Exception {
        run("power/rewrite-fabricated.json").andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(1))
                .andExpect(jsonPath("$.summary.droppedChanges").value(6));
    }

    @Test
    void invalidAiOutputIsRetriedThenFails() throws Exception {
        ai.respond("power-extract-v1", "not json", "{\"requirements\":[]}", "still not json");
        mvc.perform(request(TexFixtures.bytes("article-sample.tex"), JD, "true"))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("AI_INVALID_OUTPUT"));
        assertThat(ai.received("power-extract-v1")).hasSize(3);
    }

    @Test
    void inputErrors() throws Exception {
        byte[] tex = TexFixtures.bytes("article-sample.tex");
        expectError(request(tex, JD, null), 400, "CONSENT_REQUIRED");
        expectError(request(null, JD, "true"), 400, "CV_FILE_MISSING");
        expectError(request(tex, "too short", "true"), 400, "JOB_DESCRIPTION_TOO_SHORT");
        expectError(request(FixtureFactory.cvValidPdf(), JD, "true"), 415, "NOT_LATEX");
        expectError(request(TexFixtures.bytes("broken-braces.tex"), JD, "true"), 422, "LATEX_UNSAFE_TO_EDIT");
        expectError(request(TexFixtures.bytes("preamble-only.tex"), JD, "true"), 422, "LATEX_NO_CV_CONTENT");
        expectError(request(FixtureFactory.oversized(5 * 1024 * 1024 + 10), JD, "true"), 413, "FILE_TOO_LARGE");
        expectError(request(tex, JD, "true").param("option", "MANUAL"), 400, "OPTION_NOT_ENABLED");
        assertThat(ai.received()).isEmpty();
    }

    private void expectError(org.springframework.test.web.servlet.RequestBuilder req, int status, String code) throws Exception {
        mvc.perform(req).andExpect(status().is(status)).andExpect(jsonPath("$.code").value(code));
    }

    /** Minimal Java twin of the browser assembler: no changes applied. */
    private static String rebuild(JsonNode result) {
        StringBuilder sb = new StringBuilder();
        java.util.Map<String, String> segments = new java.util.HashMap<>();
        result.path("document").path("segments").forEach(s -> segments.put(s.path("id").asText(), s.path("original").asText()));
        java.util.Map<String, JsonNode> groups = new java.util.HashMap<>();
        result.path("document").path("groups").forEach(g -> groups.put(g.path("id").asText(), g));
        append(sb, result.path("document").path("pieces"), segments, groups);
        return sb.toString();
    }

    private static void append(StringBuilder sb, JsonNode pieces, java.util.Map<String, String> segments,
                               java.util.Map<String, JsonNode> groups) {
        for (JsonNode p : pieces) {
            switch (p.path("kind").asText()) {
                case "FIXED" -> sb.append(p.path("text").asText());
                case "SEGMENT" -> sb.append(segments.get(p.path("segmentId").asText()));
                default -> {
                    JsonNode g = groups.get(p.path("groupId").asText());
                    JsonNode items = g.path("items");
                    for (int i = 0; i < items.size(); i++) {
                        append(sb, items.get(i).path("pieces"), segments, groups);
                        if (i < g.path("separators").size()) {
                            sb.append(g.path("separators").get(i).asText());
                        }
                    }
                }
            }
        }
    }
}
