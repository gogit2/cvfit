package com.cvfit.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.config.GeminiProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.support.LogCapture;
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.TimeUnit;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.web.reactive.function.client.WebClient;

class GeminiAiClientTest {

    private static final String KEY = "AIza-TEST-SECRET-gem";
    private static final String PROMPT_TEXT = "PROMPT-CANARY-gemini";
    private static final String OK_BODY = """
            {"candidates":[{"content":{"role":"model","parts":[{"text":"{\\"a\\":"},{"text":"1}"}]}}],
             "usageMetadata":{"promptTokenCount":20,"candidatesTokenCount":5}}""";

    @RegisterExtension
    final LogCapture logs = new LogCapture();

    private MockWebServer server;
    private AiClient client;
    private final AiPrompt prompt = new AiPrompt("extract-v1", "system " + PROMPT_TEXT, "user " + PROMPT_TEXT, 0, 700);

    @BeforeEach
    void setUp() throws IOException {
        server = new MockWebServer();
        server.start();
        GeminiProperties props = new GeminiProperties("gemini-test", server.url("/").toString(), 1, true);
        client = new GeminiAiClient(GeminiAiClient.buildWebClient(WebClient.builder(), props), props, Duration.ofMillis(10)).withKey(KEY);
    }

    @AfterEach
    void tearDown() throws IOException {
        server.shutdown();
    }

    @Test
    void sendsGenerateContentInJsonModeAndJoinsParts() throws InterruptedException {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        assertThat(client.complete(prompt)).isEqualTo("{\"a\":1}");
        RecordedRequest req = server.takeRequest(1, TimeUnit.SECONDS);
        assertThat(req.getPath()).isEqualTo("/v1beta/models/gemini-test:generateContent");
        assertThat(req.getHeader("x-goog-api-key")).isEqualTo(KEY);
        String body = req.getBody().readUtf8();
        assertThat(body).contains("\"systemInstruction\"", "\"contents\"", "\"role\":\"user\"",
                "\"responseMimeType\":\"application/json\"", "\"maxOutputTokens\":700", "\"temperature\":0.0");
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void quotaErrorRetriedOnceThenAccountLimitWithReasonLogged() {
        String quota = "{\"error\":{\"code\":429,\"message\":\"Quota exceeded for free tier\",\"status\":\"RESOURCE_EXHAUSTED\"}}";
        server.enqueue(new MockResponse().setResponseCode(429).setHeader("Content-Type", "application/json").setBody(quota));
        server.enqueue(new MockResponse().setResponseCode(429).setHeader("Content-Type", "application/json").setBody(quota));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_ACCOUNT_LIMIT);
        assertThat(server.getRequestCount()).isEqualTo(2);
        assertThat(String.join("\n", logs.lines())).contains("RESOURCE_EXHAUSTED", "Quota exceeded");
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void wrongKeyIsReportedWithoutRetry() {
        server.enqueue(new MockResponse().setResponseCode(400).setHeader("Content-Type", "application/json").setBody(
                "{\"error\":{\"code\":400,\"message\":\"API key not valid. Please pass a valid API key.\",\"status\":\"INVALID_ARGUMENT\"}}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.API_KEY_INVALID);
        assertThat(server.getRequestCount()).isEqualTo(1);
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void serverErrorThenSuccess() {
        server.enqueue(new MockResponse().setResponseCode(503));
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        assertThat(client.complete(prompt)).isEqualTo("{\"a\":1}");
    }

    @Test
    void badRequestNotRetried() {
        server.enqueue(new MockResponse().setResponseCode(400).setBody("{\"error\":{\"message\":\"bad\"}}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
        assertThat(server.getRequestCount()).isEqualTo(1);
    }

    @Test
    void emptyCandidatesIsInvalidOutput() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody("{\"candidates\":[]}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_INVALID_OUTPUT);
    }

    @Test
    void reachability() throws InterruptedException {
        server.enqueue(new MockResponse().setResponseCode(200).setBody("{\"name\":\"models/gemini-test\"}"));
        assertThat(client.isReachable()).isTrue();
        assertThat(server.takeRequest(1, TimeUnit.SECONDS).getPath()).isEqualTo("/v1beta/models/gemini-test");
        server.enqueue(new MockResponse().setResponseCode(403)); // no key sent, but the service is up
        assertThat(client.isReachable()).isTrue();
        server.enqueue(new MockResponse().setResponseCode(503));
        assertThat(client.isReachable()).isFalse();
    }

    @Test
    void withoutAKeyNothingIsCalled() {
        assertThatThrownBy(() -> client.withKey(null).complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.API_KEY_REQUIRED);
        assertThat(server.getRequestCount()).isZero();
    }
}
