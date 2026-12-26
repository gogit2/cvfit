package com.cvfit.integration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.support.TestAiConfig;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class WebAppPagesIT {

    @Autowired MockMvc mvc;

    @ParameterizedTest
    @ValueSource(strings = {"/power", "/jobs", "/privacy"})
    void pagesOpenTheWebApp(String page) throws Exception {
        mvc.perform(get(page)).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/nope", "/nope.js"})
    void unknownPathsAreStillNotFound(String path) throws Exception {
        mvc.perform(get(path)).andExpect(status().isNotFound());
    }
}
