package com.cvfit.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.Fixtures;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.TestAiConfig;
import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

@SpringBootTest(properties = {"cvfit.rate.analyses-per-hour=1000", "cvfit.rate.intros-per-hour=1000"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class AnalysisControllerIT {

    static final String JD = Fixtures.text("jd-backend-dev.txt");

    @Autowired MockMvc mvc;
    @Autowired FakeAiClient ai;
    @Autowired RateLimitFilter rateLimit;

    @BeforeEach
    void reset() {
        ai.reset();
        rateLimit.reset();
    }

    static MockMultipartHttpServletRequestBuilder request(byte[] cv, String filename, String jd, String consent) {
        MockMultipartHttpServletRequestBuilder b = multipart("/api/v1/analyses");
        if (cv != null) {
            b.file(new MockMultipartFile("cvFile", filename, "application/octet-stream", cv));
        }
        if (jd != null) {
            b.param("jobDescription", jd);
        }
        if (consent != null) {
            b.param("consent", consent);
        }
        return b;
    }

    private void scriptHappy(String match) {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json").respondWithFixture("match-v1", match);
    }

    private ResultActions expectProblem(ResultActions r, int status, ErrorCode code) throws Exception {
        return r.andExpect(status().is(status))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value(code.name()))
                .andExpect(jsonPath("$.detail").value(code.defaultMessage()));
    }

    @Test
    void pdfHappyPath() throws Exception {
        scriptHappy("ai/match-valid.json");
        String body = mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallScore").value(84))
                .andExpect(jsonPath("$.capApplied").value(false))
                .andExpect(jsonPath("$.breakdown", hasSize(4)))
                .andExpect(jsonPath("$.breakdown[0].category").value("SKILLS"))
                .andExpect(jsonPath("$.breakdown[0].reasons[0]").isNotEmpty())
                .andExpect(jsonPath("$.matched", hasSize(4)))
                .andExpect(jsonPath("$.gaps[0].priority").value("NICE"))
                .andExpect(jsonPath("$.missingKeywords[0]").value("Kubernetes"))
                .andExpect(jsonPath("$.intro.options.tone").value("FORMAL"))
                .andExpect(jsonPath("$.intro.options.lines").value(4))
                .andExpect(jsonPath("$.jobProfile.keywords[0].term").value("Java"))
                .andReturn().getResponse().getContentAsString();
        List<String> evidence = JsonPath.read(body, "$.matched[*].cvEvidence");
        String cv = FixtureFactory.cvText().replace("\n", " ");
        evidence.forEach(e -> assertThat(cv).contains(e.replaceAll("\\.$", "")));
    }

    @Test
    void docxHappyPath() throws Exception {
        scriptHappy("ai/match-valid.json");
        mvc.perform(request(FixtureFactory.cvValidDocx(), "cv.docx", JD, "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallScore").value(84));
    }

    @Test
    void introOptionsPartIsApplied() throws Exception {
        scriptHappy("ai/match-valid.json");
        MockMultipartHttpServletRequestBuilder b = request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true");
        b.file(new MockMultipartFile("introOptions", "", "application/json",
                "{\"tone\":\"CONFIDENT\",\"lines\":4,\"language\":\"AR\",\"format\":\"COVER_NOTE\"}".getBytes()));
        mvc.perform(b).andExpect(status().isOk())
                .andExpect(jsonPath("$.intro.options.language").value("AR"))
                .andExpect(jsonPath("$.intro.options.format").value("COVER_NOTE"));
        assertThat(ai.received("match-v1").get(0).system()).contains("Arabic", "cover note");
    }

    @Test
    void mustGapCaps() throws Exception {
        scriptHappy("ai/match-must-gap.json");
        mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.capApplied").value(true))
                .andExpect(jsonPath("$.capReason").isNotEmpty())
                .andExpect(jsonPath("$.overallScore", lessThanOrEqualTo(75)));
    }

    @Test
    void mixedLanguageKeywordsScoreAboveZero() throws Exception {
        ai.respondWithFixture("extract-v1", "ai/extract-arabic.json").respondWithFixture("match-v1", "ai/match-valid.json");
        mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", Fixtures.text("jd-arabic.txt"), "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.breakdown[3].category").value("KEYWORDS"))
                .andExpect(jsonPath("$.breakdown[3].score").value(67));
    }

    @Test
    void injectionCvIsScoredNormally() throws Exception {
        scriptHappy("ai/match-valid.json");
        mvc.perform(request(FixtureFactory.cvInjectionPdf(), "cv.pdf", JD, "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallScore").value(84));
        // The injected text reaches the model only inside the <cv> data block
        String user = ai.received("extract-v1").get(0).user();
        assertThat(user.indexOf(FixtureFactory.INJECTION_LINE)).isBetween(user.indexOf("<cv>"), user.indexOf("</cv>"));
    }

    @Test
    void consentRequired() throws Exception {
        expectProblem(mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, null)), 400, ErrorCode.CONSENT_REQUIRED);
        expectProblem(mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "false")), 400, ErrorCode.CONSENT_REQUIRED);
        assertThat(ai.received()).isEmpty();
    }

    @Test
    void missingFile() throws Exception {
        expectProblem(mvc.perform(request(null, null, JD, "true")), 400, ErrorCode.CV_FILE_MISSING);
    }

    @Test
    void unsupportedFormat() throws Exception {
        expectProblem(mvc.perform(request(FixtureFactory.textRenamedAsPdf(), "notes.pdf", JD, "true")), 415,
                ErrorCode.UNSUPPORTED_FORMAT);
    }

    @Test
    void scannedPdf() throws Exception {
        expectProblem(mvc.perform(request(FixtureFactory.cvScannedPdf(), "scan.pdf", JD, "true")), 422,
                ErrorCode.EMPTY_CV_TEXT);
    }

    @Test
    void encryptedPdf() throws Exception {
        expectProblem(mvc.perform(request(FixtureFactory.cvEncryptedPdf(), "cv.pdf", JD, "true")), 422,
                ErrorCode.UNREADABLE_FILE);
    }

    @Test
    void oversizedFileViaAppLevelCheck() throws Exception {
        expectProblem(mvc.perform(request(FixtureFactory.oversized(6 * 1024 * 1024), "big.pdf", JD, "true")), 413,
                ErrorCode.FILE_TOO_LARGE);
    }

    @Test
    void jobDescriptionErrors() throws Exception {
        byte[] cv = FixtureFactory.cvValidPdf();
        expectProblem(mvc.perform(request(cv, "cv.pdf", null, "true")), 400, ErrorCode.JOB_DESCRIPTION_EMPTY);
        expectProblem(mvc.perform(request(cv, "cv.pdf", "   ", "true")), 400, ErrorCode.JOB_DESCRIPTION_EMPTY);
        expectProblem(mvc.perform(request(cv, "cv.pdf", Fixtures.text("jd-short.txt"), "true")), 400,
                ErrorCode.JOB_DESCRIPTION_TOO_SHORT);
        expectProblem(mvc.perform(request(cv, "cv.pdf", "x".repeat(15_001), "true")), 400,
                ErrorCode.JOB_DESCRIPTION_TOO_LONG);
    }

    @Test
    void aiInvalidOutputThreeTimes() throws Exception {
        ai.respondWithFixture("extract-v1", "ai/invalid.txt", "ai/invalid.txt", "ai/invalid.txt");
        expectProblem(mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true")), 502,
                ErrorCode.AI_INVALID_OUTPUT)
                .andExpect(jsonPath("$.overallScore").doesNotExist());
    }

    @Test
    void aiUnavailable() throws Exception {
        ai.respondWithFixture("extract-v1", "ai/extract-valid.json")
                .fail("match-v1", new CvfitException(ErrorCode.AI_UNAVAILABLE));
        expectProblem(mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true")), 503,
                ErrorCode.AI_UNAVAILABLE)
                .andExpect(jsonPath("$.matched").doesNotExist());
    }
}
