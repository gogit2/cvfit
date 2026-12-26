package com.cvfit.integration;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static com.cvfit.integration.AnalysisControllerIT.JD;
import static com.cvfit.integration.AnalysisControllerIT.request;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AvailabilityService;
import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.FakeRegistry;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.Fixtures;
import com.cvfit.support.TestAiConfig;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** US1 / US4: options listing, availability, per-analysis routing, training-use consent (spec 002). */
class OptionsAndRoutingIT {

    abstract static class Base {
        @Autowired MockMvc mvc;
        @Autowired FakeAiClient ai;
        @Autowired FakeRegistry registry;
        @Autowired AvailabilityService availability;
        @Autowired RateLimitFilter rateLimit;
        @Autowired ObjectMapper mapper;

        @BeforeEach
        void reset() {
            ai.reset();
            registry.clearOverrides();
            availability.refresh();
            rateLimit.reset();
        }

        void scriptHappy() {
            ai.respondWithFixture("extract-v1", "ai/extract-valid.json").respondWithFixture("match-v1", "ai/match-valid.json");
        }
    }

    @Nested
    @SpringBootTest(properties = {"cvfit.rate.analyses-per-hour=1000", "cvfit.rate.intros-per-hour=1000"})
    @AutoConfigureMockMvc
    @Import(TestAiConfig.class)
    class AllEnabled extends Base {

        @Test
        void listsEnabledOptionsWithMetadata() throws Exception {
            mvc.perform(get("/api/v1/options")).andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(6)))
                    .andExpect(jsonPath("$[0].id").value("CLAUDE"))
                    .andExpect(jsonPath("$[0].kind").value("SERVER"))
                    .andExpect(jsonPath("$[0].recipient").value("Anthropic (Claude)"))
                    .andExpect(jsonPath("$[0].available").value(true))
                    .andExpect(jsonPath("$[0].isDefault").value(true))
                    .andExpect(jsonPath("$[2].id").value("GEMINI"))
                    .andExpect(jsonPath("$[2].requiresTrainingConsent").value(true))
                    .andExpect(jsonPath("$[3].id").value("GROQ"))
                    .andExpect(jsonPath("$[3].requiresTrainingConsent").value(false))
                    .andExpect(jsonPath("$[4].kind").value("MANUAL"))
                    .andExpect(jsonPath("$[?(@.isDefault == true)]", hasSize(1)));
        }

        @Test
        void hostedOptionsAskForTheUsersKeyAndRejectRequestsWithoutIt() throws Exception {
            mvc.perform(get("/api/v1/options"))
                    .andExpect(jsonPath("$[0].requiresApiKey").value(true))
                    .andExpect(jsonPath("$[1].requiresApiKey").value(false))
                    .andExpect(jsonPath("$[2].requiresApiKey").value(true))
                    .andExpect(jsonPath("$[3].requiresApiKey").value(true))
                    .andExpect(jsonPath("$[4].requiresApiKey").value(false));
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").header("X-AI-Key", ""))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("API_KEY_REQUIRED"))
                    .andExpect(jsonPath("$.option").value("CLAUDE"));
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").header("X-AI-Key", "bad key with spaces"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("API_KEY_INVALID"))
                    .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("bad key"))));
            assertThat(ai.received()).isEmpty();
        }

        @Test
        void localOptionNeedsNoKey() throws Exception {
            scriptHappy();
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "LOCAL").header("X-AI-Key", ""))
                    .andExpect(status().isOk());
        }

        @Test
        void unreachableServerOptionsAreGreyedOutAndDefaultMovesToManual() throws Exception {
            ai.reachable(false);
            availability.refresh();
            mvc.perform(get("/api/v1/options")).andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].available").value(false))
                    .andExpect(jsonPath("$[0].unavailableReason").isNotEmpty())
                    .andExpect(jsonPath("$[4].available").value(true))
                    .andExpect(jsonPath("$[4].isDefault").value(true));
        }

        @Test
        void optionRoutesToItsProviderAndIsReported() throws Exception {
            scriptHappy();
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "LOCAL"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.option").value("LOCAL"))
                    .andExpect(jsonPath("$.unverifiedCitations").value(0));
            assertThat(registry.lastProvider()).isEqualTo("OLLAMA");
        }

        @Test
        void missingOptionUsesDefault() throws Exception {
            scriptHappy();
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.option").value("CLAUDE"));
        }

        @Test
        void manualOptionIsNotAServerAnalysis() throws Exception {
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "MANUAL"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
            assertThat(ai.received()).isEmpty();
        }

        @Test
        void groqRunsOnTheUsersKeyWithoutTrainingConsent() throws Exception {
            scriptHappy();
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "GROQ"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.option").value("GROQ"));
            assertThat(registry.lastProvider()).isEqualTo("GROQ");
        }

        @Test
        void geminiRequiresTrainingConsent() throws Exception {
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "GEMINI"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("TRAINING_CONSENT_REQUIRED"))
                    .andExpect(jsonPath("$.option").value("GEMINI"));
            assertThat(ai.received()).isEmpty();
            scriptHappy();
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "GEMINI")
                            .param("trainingConsent", "true"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.option").value("GEMINI"));
            assertThat(registry.lastProvider()).isEqualTo("GEMINI");
        }

        @Test
        void introRegenerationHonoursOptionAndConsent() throws Exception {
            ObjectNode ex = (ObjectNode) mapper.readTree(Fixtures.text("ai/extract-valid.json"));
            ObjectNode body = mapper.createObjectNode();
            body.set("candidateProfile", ex.get("candidateProfile"));
            body.set("jobProfile", ex.get("jobProfile"));
            body.set("options", mapper.readTree("{\"lines\":2}"));
            body.put("option", "GEMINI");
            mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content(body.toString()))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("TRAINING_CONSENT_REQUIRED"));
            body.put("trainingConsent", true);
            ai.respondWithFixture("intro-v1", "ai/intro-2-lines.json");
            mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content(body.toString()))
                    .andExpect(status().isOk());
            assertThat(registry.lastProvider()).isEqualTo("GEMINI");
        }

        @Test
        void providerFailureNamesTheOption() throws Exception {
            ai.fail("extract-v1", new CvfitException(ErrorCode.AI_UNAVAILABLE));
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "LOCAL"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"))
                    .andExpect(jsonPath("$.option").value("LOCAL"));
        }

        @Test
        void contactDetailsNeverReachTheProvider() throws Exception {
            scriptHappy();
            mvc.perform(request(FixtureFactory.cvWithContactsPdf(), "cv.pdf", JD, "true")).andExpect(status().isOk());
            String prompt = ai.received("extract-v1").get(0).user();
            assertThat(prompt).doesNotContain(FixtureFactory.CONTACT_EMAIL, FixtureFactory.CONTACT_PHONE,
                    FixtureFactory.CONTACT_LINK).contains("[email removed]", "[phone removed]", "[link removed]");
        }
    }

    @Nested
    @SpringBootTest(properties = {"cvfit.options.enabled=claude,manual", "cvfit.options.default-option=claude"})
    @AutoConfigureMockMvc
    @Import(TestAiConfig.class)
    class Restricted extends Base {

        @Test
        void onlyEnabledOptionsListedAndOthersRejected() throws Exception {
            mvc.perform(get("/api/v1/options")).andExpect(jsonPath("$", hasSize(2)));
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "LOCAL"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
            mvc.perform(request(FixtureFactory.cvValidPdf(), "cv.pdf", JD, "true").param("option", "GEMINI")
                            .param("trainingConsent", "true"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_NOT_ENABLED"));
            assertThat(ai.received()).isEmpty();
        }
    }
}
