package com.cvfit.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.config.OllamaProperties;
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

class OllamaAiClientTest {

    private static final String PROMPT_TEXT = "PROMPT-CANARY-0llama";
    private static final String OK_BODY = """
            {"model":"m","message":{"role":"assistant","content":"{\\"a\\":1}"},"done":true,
             "prompt_eval_count":12,"eval_count":4}""";

    @RegisterExtension
    final LogCapture logs = new LogCapture();

    private MockWebServer server;
    private OllamaAiClient client;
    private final AiPrompt prompt = new AiPrompt("match-v1", "system " + PROMPT_TEXT, "user " + PROMPT_TEXT, 0.7, 800);

    @BeforeEach
    void setUp() throws IOException {
        server = new MockWebServer();
        server.start();
        OllamaProperties props = new OllamaProperties(server.url("/").toString(), "qwen-test", 1, 8192);
        client = new OllamaAiClient(OllamaAiClient.buildWebClient(WebClient.builder(), props), props, Duration.ofMillis(10));
    }

    @AfterEach
    void tearDown() throws IOException {
        server.shutdown();
    }

    @Test
    void sendsChatRequestInJsonModeAndReturnsContent() throws InterruptedException {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        assertThat(client.complete(prompt)).isEqualTo("{\"a\":1}");

        RecordedRequest req = server.takeRequest(1, TimeUnit.SECONDS);
        assertThat(req.getPath()).isEqualTo("/api/chat");
        String body = req.getBody().readUtf8();
        assertThat(body).contains("\"model\":\"qwen-test\"", "\"stream\":false", "\"format\":\"json\"",
                "\"role\":\"system\"", "\"role\":\"user\"", "\"temperature\":0.7", "\"num_predict\":800",
                "\"num_ctx\":8192");
        logs.assertNotContains(PROMPT_TEXT);
    }

    @Test
    void warnsWhenPromptMayExceedContextAndCapsOutput() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        AiPrompt big = new AiPrompt("extract-v1", "s", "x".repeat(30_000), 0, 8000);
        client.complete(big);
        assertThat(String.join("\n", logs.lines())).contains("Prompt may exceed context window", "numCtx=8192");
        assertThat(logs.lines()).noneMatch(l -> l.contains("xxxxxxxx"));
    }

    @Test
    void cappedNumPredict() throws InterruptedException {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        client.complete(new AiPrompt("extract-v1", "s", "u", 0, 8000));
        assertThat(server.takeRequest(1, TimeUnit.SECONDS).getBody().readUtf8()).contains("\"num_predict\":4096");
    }

    @Test
    void reachableOnlyWhenModelInstalled() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json")
                .setBody("{\"models\":[{\"name\":\"qwen-test\"}]}"));
        assertThat(client.isReachable()).isTrue();
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json")
                .setBody("{\"models\":[{\"name\":\"other:7b\"}]}"));
        assertThat(client.isReachable()).isFalse();
        server.enqueue(new MockResponse().setResponseCode(500));
        assertThat(client.isReachable()).isFalse();
    }

    @Test
    void retriesOnceOnServerError() {
        server.enqueue(new MockResponse().setResponseCode(500));
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        assertThat(client.complete(prompt)).isEqualTo("{\"a\":1}");
        assertThat(server.getRequestCount()).isEqualTo(2);
    }

    @Test
    void missingModelIsUnavailableAndLogsReason() {
        server.enqueue(new MockResponse().setResponseCode(404).setHeader("Content-Type", "application/json")
                .setBody("{\"error\":\"model 'qwen-test' not found\"}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
        assertThat(server.getRequestCount()).isEqualTo(1);
        assertThat(String.join("\n", logs.lines())).contains("model 'qwen-test' not found");
    }

    @Test
    void serverNotRunningIsUnavailable() throws IOException {
        server.shutdown();
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
        logs.assertNotContains(PROMPT_TEXT);
    }

    @Test
    void missingContentIsInvalidOutput() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody("{\"done\":true}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_INVALID_OUTPUT);
    }
}
