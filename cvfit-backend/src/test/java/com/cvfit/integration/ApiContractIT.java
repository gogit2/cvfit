package com.cvfit.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.error.ErrorCode;
import com.cvfit.support.TestAiConfig;
import com.jayway.jsonpath.JsonPath;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.yaml.snakeyaml.Yaml;

/** Keeps the implementation aligned with specs/001-cv-match-intro/contracts/openapi.yaml. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class ApiContractIT {

    static final Path CONTRACT = Path.of("..", "specs", "001-cv-match-intro", "contracts", "openapi.yaml");

    @Autowired MockMvc mvc;

    @SuppressWarnings("unchecked")
    private static Map<String, Object> contract() throws Exception {
        try (InputStream in = Files.newInputStream(CONTRACT)) {
            return new Yaml().load(in);
        }
    }

    @Test
    void generatedDocsExposeContractPathsAndResponses() throws Exception {
        String docs = mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Map<String, Object> paths = JsonPath.read(docs, "$.paths");
        assertThat(paths).containsKeys("/api/v1/analyses", "/api/v1/intros");

        Map<String, Object> analyses = JsonPath.read(docs, "$.paths['/api/v1/analyses'].post.responses");
        assertThat(analyses).containsKeys("200", "400", "413", "415", "422", "429", "502", "503");
        Map<String, Object> intros = JsonPath.read(docs, "$.paths['/api/v1/intros'].post.responses");
        assertThat(intros).containsKeys("200", "400", "429", "502", "503");
        Map<String, Object> power = JsonPath.read(docs, "$.paths['/api/v1/power-cvs'].post.responses");
        assertThat(power).containsKeys("200", "400", "413", "415", "422", "429", "502", "503");
        Map<String, Object> plan = JsonPath.read(docs, "$.paths['/api/v1/job-search-plans'].post.responses");
        assertThat(plan).containsKeys("200", "400", "413", "415", "422", "429", "502", "503");
        Map<String, Object> step = JsonPath.read(docs, "$.paths['/api/v1/job-search-steps'].post.responses");
        assertThat(step).containsKeys("200", "400", "429", "502", "503");

        @SuppressWarnings("unchecked")
        Map<String, Object> contractPaths = (Map<String, Object>) contract().get("paths");
        assertThat(contractPaths).containsOnlyKeys("/analyses", "/intros", "/options", "/manual-prompts",
                "/manual-analyses", "/manual-prompts/intro", "/manual-intros", "/power-cvs",
                "/power-manual-prompts", "/power-manual-results", "/job-search-plans", "/job-search-steps",
                "/job-boards");
        for (String path : contractPaths.keySet()) {
            assertThat(paths).as("implemented: " + path).containsKey("/api/v1" + path);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void errorCodesMatchContractEnum() throws Exception {
        Map<String, Object> schemas = (Map<String, Object>) ((Map<String, Object>) contract().get("components")).get("schemas");
        Map<String, Object> problem = (Map<String, Object>) schemas.get("Problem");
        Map<String, Object> code = (Map<String, Object>) ((Map<String, Object>) problem.get("properties")).get("code");
        List<String> contractCodes = (List<String>) code.get("enum");
        List<String> implCodes = Arrays.stream(ErrorCode.values()).map(Enum::name).toList();
        assertThat(implCodes).containsExactlyInAnyOrderElementsOf(contractCodes);
    }

    @Test
    void contractVersionIncludesJobSearch() throws Exception {
        assertThat(((Map<?, ?>) contract().get("info")).get("version")).isEqualTo("1.4.0");
    }

    @Test
    void docsNotExposedThroughActuatorBeyondHealth() throws Exception {
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mvc.perform(get("/actuator/env")).andExpect(status().isNotFound());
    }
}
