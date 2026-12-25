package com.cvfit.integration;

import static com.cvfit.integration.AnalysisControllerIT.request;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.ratelimit.RateLimitFilter;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.TestAiConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {"cvfit.rate.analyses-per-hour=2", "cvfit.rate.intros-per-hour=2",
        "cvfit.rate.power-per-hour=2", "cvfit.rate.job-plans-per-hour=1", "cvfit.rate.job-steps-per-hour=2",
        "cvfit.trusted-proxies=10.0.0.1"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class RateLimitIT {

    @Autowired MockMvc mvc;
    @Autowired RateLimitFilter rateLimit;

    @BeforeEach
    void reset() {
        rateLimit.reset();
    }

    @Test
    void analysesLimitedPerIp() throws Exception {
        byte[] cv = FixtureFactory.cvValidPdf();
        // Consent missing: cheap requests that still count against the limit
        mvc.perform(request(cv, "cv.pdf", "jd", null)).andExpect(status().isBadRequest());
        mvc.perform(request(cv, "cv.pdf", "jd", null)).andExpect(status().isBadRequest());
        mvc.perform(request(cv, "cv.pdf", "jd", null))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.retryAfterSeconds").isNumber());

        // A different client is not affected
        mvc.perform(request(cv, "cv.pdf", "jd", null).with(r -> {
            r.setRemoteAddr("192.168.1.50");
            return r;
        })).andExpect(status().isBadRequest());
    }

    @Test
    void forwardedForHonouredOnlyFromTrustedProxy() throws Exception {
        byte[] cv = FixtureFactory.cvValidPdf();
        for (int i = 0; i < 2; i++) {
            mvc.perform(request(cv, "cv.pdf", "jd", null).header("X-Forwarded-For", "203.0.113.7"))
                    .andExpect(status().isBadRequest());
        }
        // Untrusted peer: X-Forwarded-For ignored, so the same 127.0.0.1 bucket is now exhausted
        mvc.perform(request(cv, "cv.pdf", "jd", null).header("X-Forwarded-For", "198.51.100.9"))
                .andExpect(status().isTooManyRequests());
        // Trusted proxy: the forwarded client IP gets its own bucket
        mvc.perform(request(cv, "cv.pdf", "jd", null).header("X-Forwarded-For", "198.51.100.9").with(r -> {
            r.setRemoteAddr("10.0.0.1");
            return r;
        })).andExpect(status().isBadRequest());
    }

    @Test
    void introsLimitedSeparately() throws Exception {
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    @Test
    void powerLimitedSeparately() throws Exception {
        for (int i = 0; i < 2; i++) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart("/api/v1/power-cvs"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart("/api/v1/power-cvs"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
        // The analysis bucket is unaffected.
        mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void jobSearchHasItsOwnLimits() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart("/api/v1/job-search-plans"))
                .andExpect(status().isBadRequest());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart("/api/v1/job-search-plans"))
                .andExpect(status().isTooManyRequests());
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/v1/job-search-steps").contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/v1/job-search-steps").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
        mvc.perform(post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }
}
