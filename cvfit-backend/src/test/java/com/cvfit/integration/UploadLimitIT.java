package com.cvfit.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.support.FixtureFactory;
import com.cvfit.support.TestAiConfig;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

/** Exercises the real servlet container's multipart limit (MockMvc bypasses it). */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestAiConfig.class)
class UploadLimitIT {

    @LocalServerPort int port;

    @Test
    void sevenMegabyteUploadIsRejectedWith413() {
        MultipartBodyBuilder body = new MultipartBodyBuilder();
        body.part("cvFile", new ByteArrayResource(FixtureFactory.oversized(7 * 1024 * 1024)) {
            @Override
            public String getFilename() {
                return "big.pdf";
            }
        });
        body.part("jobDescription", "x".repeat(200));
        body.part("consent", "true");

        HttpClientErrorException ex = org.junit.jupiter.api.Assertions.assertThrows(HttpClientErrorException.class,
                () -> RestClient.create("http://localhost:" + port).post().uri("/api/v1/analyses")
                        .contentType(MediaType.MULTIPART_FORM_DATA).body(body.build()).retrieve().toBodilessEntity());
        assertThat(ex.getStatusCode().value()).isEqualTo(413);
        assertThat(ex.getResponseBodyAsString()).contains("\"code\":\"FILE_TOO_LARGE\"");
    }
}
