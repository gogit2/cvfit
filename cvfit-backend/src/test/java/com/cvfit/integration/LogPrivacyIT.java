package com.cvfit.integration;

import static com.cvfit.integration.AnalysisControllerIT.request;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.Fixtures;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.LogCapture;
import com.cvfit.support.TestAiConfig;
import com.cvfit.support.TexFixtures;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.io.File;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** SC-006 / Principle II: CV and job description content never reaches logs or disk. */
@SpringBootTest(properties = {"cvfit.rate.analyses-per-hour=1000", "cvfit.rate.power-per-hour=1000",
        "cvfit.rate.manual-per-hour=1000"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class LogPrivacyIT {

    static final String JD_CANARY = "CANARY-JD-55b2";
    static final String JD = Fixtures.text("jd-backend-dev.txt") + "\nTeam code " + JD_CANARY;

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

    @Test
    void noContentInLogsOrTempFilesAcrossAllPaths() throws Exception {
        Set<String> tmpBefore = tmpFiles();

        ai.respondWithFixture("extract-v1", "ai/extract-valid.json").respondWithFixture("match-v1", "ai/match-valid.json");
        mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true")).andExpect(status().isOk());

        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .respondWithFixture("match-v1", "ai/match-missing-assessment.json", "ai/match-missing-assessment.json",
                        "ai/match-missing-assessment.json");
        mvc.perform(request(FixtureFactory.cvValidDocx(), "cv.docx", JD, "true")).andExpect(status().is(502));

        ai.fail("extract-v1", new CvfitException(ErrorCode.AI_UNAVAILABLE));
        mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true")).andExpect(status().is(503));

        ai.fail("extract-v1", new IllegalStateException("boom " + FixtureFactory.CV_CANARY));
        mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true")).andExpect(status().is(500));

        mvc.perform(request(FixtureFactory.cvEncryptedPdf(), "cv.pdf", JD, "true")).andExpect(status().is(422));
        mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD_CANARY, "true")).andExpect(status().is(400));

        assertThat(logs.lines()).isNotEmpty();
        logs.assertNotContains(FixtureFactory.CV_CANARY, JD_CANARY, "Built REST APIs with Spring Boot");
        assertThat(tmpFiles()).as("no new temp files").isSubsetOf(tmpBefore);
    }

    /** Spec 004 (Q12): canaries in the .tex body, header email, comment and JD never reach the logs. */
    @Test
    void powerEndpointsLogNoContent() throws Exception {
        String bodyCanary = "zqcanarybody";
        String mailCanary = "canary.mail77@example.com";
        String commentCanary = "CANARY-COMMENT-91";
        String tex = TexFixtures.text("article-sample.tex")
                .replace("finance department", "finance department " + bodyCanary)
                .replace("jane.doe@example.com", mailCanary)
                .replace("secret note", commentCanary);
        byte[] texBytes = tex.getBytes(StandardCharsets.UTF_8);
        String jd = TexFixtures.jd("backend-java.txt") + "\nTeam code " + JD_CANARY;
        Set<String> tmpBefore = tmpFiles();

        ai.respondWithFixture("power-extract-v1", "power/extract-valid.json")
                .respondWithFixture("power-rewrite-v1", "power/rewrite-valid.json");
        mvc.perform(PowerControllerIT.request(texBytes, jd, "true")).andExpect(status().isOk());

        ai.fail("power-rewrite-v1", new IllegalStateException("boom " + bodyCanary));
        ai.respondWithFixture("power-extract-v1", "power/extract-valid.json");
        mvc.perform(PowerControllerIT.request(texBytes, jd, "true")).andExpect(status().is(500));

        mvc.perform(PowerManualControllerIT.promptRequest(texBytes, "MANUAL"))
                .andExpect(status().isOk());
        ObjectNode body = mapper.createObjectNode();
        body.put("option", "MANUAL");
        body.put("texSource", tex);
        body.put("answer", Fixtures.text("power/manual-answer-valid.json"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/power-manual-results")
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body)))
                .andExpect(status().isOk());
        body.put("answer", "not json " + bodyCanary);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/power-manual-results")
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body)))
                .andExpect(status().is(422));

        assertThat(logs.lines()).isNotEmpty();
        logs.assertNotContains(bodyCanary, mailCanary, commentCanary, JD_CANARY, "payment services");
        assertThat(tmpFiles()).as("no new temp files").isSubsetOf(tmpBefore);
    }

    private static Set<String> tmpFiles() {
        String[] names = new File(System.getProperty("java.io.tmpdir")).list();
        return names == null ? Set.of() : new HashSet<>(Arrays.asList(names));
    }
}
