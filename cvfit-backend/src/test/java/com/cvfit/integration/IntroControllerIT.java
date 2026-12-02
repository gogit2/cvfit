package com.cvfit.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.Fixtures;
import com.cvfit.support.LogCapture;
import com.cvfit.support.TestAiConfig;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@SpringBootTest(properties = {"cvfit.rate.intros-per-hour=1000"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class IntroControllerIT {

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

    private ObjectNode validRequest(String options) throws Exception {
        ObjectNode ex = (ObjectNode) mapper.readTree(Fixtures.text("ai/extract-valid.json"));
        ObjectNode req = mapper.createObjectNode();
        req.set("candidateProfile", ex.get("candidateProfile"));
        req.set("jobProfile", ex.get("jobProfile"));
        req.set("options", mapper.readTree(options));
        return req;
    }

    private ResultActions send(ObjectNode body) throws Exception {
        return mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(body)));
    }

    @Test
    void regeneratesWithRequestedOptions() throws Exception {
        ai.respondWithFixture("intro-v1", "ai/intro-arabic-2-lines.json");
        send(validRequest("{\"tone\":\"FRIENDLY\",\"lines\":2,\"language\":\"AR\",\"format\":\"LINKEDIN_MESSAGE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.text").isNotEmpty())
                .andExpect(jsonPath("$.options.lines").value(2))
                .andExpect(jsonPath("$.options.language").value("AR"))
                .andExpect(jsonPath("$.options.linesValid").doesNotExist());
        // Profile evidence text must not be logged
        logs.assertNotContains("Built REST APIs with Spring Boot");
    }

    @Test
    void invalidRequests() throws Exception {
        expectInvalid(send(validRequest("{\"lines\":3}")));
        expectInvalid(send(validRequest("{\"tone\":\"ANGRY\"}")));
        ObjectNode noProfile = validRequest("{}");
        noProfile.remove("candidateProfile");
        expectInvalid(send(noProfile));
        ObjectNode tooManySkills = validRequest("{}");
        ArrayNode skills = (ArrayNode) tooManySkills.with("candidateProfile").get("skills");
        for (int i = 0; i < 81; i++) {
            skills.addObject().put("name", "S" + i).put("evidence", "e" + i);
        }
        expectInvalid(send(tooManySkills));
        mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content("not json"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INTRO_REQUEST"));
        assertThat(ai.received()).isEmpty();
    }

    @Test
    void aiInvalidThreeTimes() throws Exception {
        ai.respond("intro-v1", "x", "y", "z");
        send(validRequest("{}")).andExpect(status().is(502)).andExpect(jsonPath("$.code").value("AI_INVALID_OUTPUT"));
    }

    @Test
    void aiUnavailable() throws Exception {
        ai.fail("intro-v1", new CvfitException(ErrorCode.AI_UNAVAILABLE));
        send(validRequest("{}")).andExpect(status().is(503)).andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"));
    }

    private static void expectInvalid(ResultActions r) throws Exception {
        r.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_INTRO_REQUEST"));
    }
}
