package com.cvfit.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.config.CvfitProperties;
import com.cvfit.config.WebClientConfig;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.support.LogCapture;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.web.reactive.function.client.WebClient;

/** Lives in the client package to use the package-private backoff constructor. */
class ClaudeAiClientTest {

    private static final String KEY = "sk-test-SECRET-KEY-123";
    private static final String PROMPT_TEXT = "PROMPT-CANARY-c9e1";
    private static final String OK_BODY = """
            {"content":[{"type":"text","text":"{\\"a\\":1}"}],"usage":{"input_tokens":10,"output_tokens":5}}""";

    @RegisterExtension
    final LogCapture logs = new LogCapture();

    private MockWebServer server;
    private AiClient client;
    private final AiPrompt prompt = new AiPrompt("extract-v1", "system " + PROMPT_TEXT, "user " + PROMPT_TEXT, 0, 500);

    @BeforeEach
    void setUp() throws IOException {
        server = new MockWebServer();
        server.start();
        CvfitProperties props = new CvfitProperties(
                new CvfitProperties.Ai("claude-test", server.url("/").toString(), 1, 2),
                List.of(), List.of(), new CvfitProperties.Rate(10, 30, 30));
        WebClient webClient = new WebClientConfig().aiWebClient(WebClient.builder(), props);
        client = new ClaudeAiClient(webClient, props, Duration.ofMillis(10)).withKey(KEY);
    }

    @AfterEach
    void tearDown() throws IOException {
        server.shutdown();
    }

    @Test
    void sendsCorrectRequestAndReturnsText() throws InterruptedException {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        assertThat(client.complete(prompt)).isEqualTo("{\"a\":1}");

        RecordedRequest req = server.takeRequest(1, TimeUnit.SECONDS);
        assertThat(req.getPath()).isEqualTo("/v1/messages");
        assertThat(req.getHeader("x-api-key")).isEqualTo(KEY);
        assertThat(req.getHeader("anthropic-version")).isEqualTo("2023-06-01");
        String body = req.getBody().readUtf8();
        assertThat(body).contains("\"model\":\"claude-test\"", "\"max_tokens\":4500", "\"role\":\"user\"",
                "\"output_config\":{\"effort\":\"low\"}");
        // Current Claude models answer 400 when sampling settings are sent.
        assertThat(body).doesNotContain("temperature", "top_p", "top_k");
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void blankEffortIsNotSent() throws InterruptedException {
        CvfitProperties props = new CvfitProperties(
                new CvfitProperties.Ai("m", server.url("/").toString(), 1, 2, ""),
                List.of(), List.of(), new CvfitProperties.Rate(10, 30, 30));
        AiClient noEffort = new ClaudeAiClient(
                new WebClientConfig().aiWebClient(WebClient.builder(), props), props, Duration.ZERO).withKey(KEY);
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        noEffort.complete(prompt);
        assertThat(server.takeRequest(1, TimeUnit.SECONDS).getBody().readUtf8()).doesNotContain("output_config");
    }

    @Test
    void thinkingBlocksAreSkipped() {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody("""
                {"content":[{"type":"thinking","thinking":"","signature":"x"},{"type":"text","text":"{}"}],
                 "stop_reason":"end_turn"}"""));
        assertThat(client.complete(prompt)).isEqualTo("{}");
    }

    @ParameterizedTest
    @ValueSource(strings = {"refusal", "max_tokens", "model_context_window_exceeded"})
    void refusedOrCutOffAnswerIsInvalidOutputWithoutRetry(String stopReason) {
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(
                "{\"content\":[{\"type\":\"text\",\"text\":\"" + PROMPT_TEXT + "\"}],\"stop_reason\":\""
                        + stopReason + "\"}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_INVALID_OUTPUT);
        assertThat(server.getRequestCount()).isEqualTo(1);
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void retriesOnceOn503ThenSucceeds() {
        server.enqueue(new MockResponse().setResponseCode(503));
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY));
        assertThat(client.complete(prompt)).isEqualTo("{\"a\":1}");
        assertThat(server.getRequestCount()).isEqualTo(2);
    }

    @Test
    void twoFailuresGiveAiUnavailable() {
        server.enqueue(new MockResponse().setResponseCode(503).setBody("err " + PROMPT_TEXT));
        server.enqueue(new MockResponse().setResponseCode(500));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @ParameterizedTest
    @CsvSource({"401,x,API_KEY_INVALID", "403,x,API_KEY_INVALID", "402,x,AI_ACCOUNT_LIMIT", "429,x,AI_ACCOUNT_LIMIT",
            "400,Your credit balance is too low,AI_ACCOUNT_LIMIT", "400,x,AI_UNAVAILABLE"})
    void accountProblemsHaveTheirOwnCodes(int status, String message, ErrorCode expected) {
        MockResponse response = new MockResponse().setResponseCode(status).setHeader("Content-Type", "application/json")
                .setBody("{\"error\":{\"type\":\"t\",\"message\":\"" + message + "\"}}");
        server.enqueue(response);
        server.enqueue(response);
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(expected);
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void providerErrorTypeAndMessageAreLogged() {
        server.enqueue(new MockResponse().setResponseCode(400).setHeader("Content-Type", "application/json")
                .setBody("{\"type\":\"error\",\"error\":{\"type\":\"invalid_request_error\","
                        + "\"message\":\"Your credit balance is too low to access the Anthropic API.\"}}"));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_ACCOUNT_LIMIT);
        assertThat(String.join("\n", logs.lines()))
                .contains("status=400", "errorType=invalid_request_error", "credit balance is too low");
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void reachabilityUsesModelsEndpoint() throws InterruptedException {
        server.enqueue(new MockResponse().setResponseCode(200).setBody("{\"data\":[]}"));
        assertThat(client.isReachable()).isTrue();
        RecordedRequest req = server.takeRequest(1, TimeUnit.SECONDS);
        assertThat(req.getMethod()).isEqualTo("GET");
        assertThat(req.getPath()).isEqualTo("/v1/models");
        assertThat(req.getHeader("x-api-key")).isNull();
        server.enqueue(new MockResponse().setResponseCode(401)); // no key sent, but the service is up
        assertThat(client.isReachable()).isTrue();
        server.enqueue(new MockResponse().setResponseCode(503));
        assertThat(client.isReachable()).isFalse();
        logs.assertNotContains(KEY);
    }

    @Test
    void clientErrorIsNotRetried() {
        server.enqueue(new MockResponse().setResponseCode(400));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
        assertThat(server.getRequestCount()).isEqualTo(1);
    }

    @Test
    void promptTimeoutOverridesDefault() {
        // Default timeout is 1 s; a 2 s response succeeds only with the per-prompt override (004 R10).
        server.enqueue(new MockResponse().setHeader("Content-Type", "application/json").setBody(OK_BODY)
                .setHeadersDelay(2, TimeUnit.SECONDS));
        assertThat(client.complete(prompt.withTimeout(5))).isEqualTo("{\"a\":1}");
        assertThat(server.getRequestCount()).isEqualTo(1);
    }

    @Test
    void timeoutGivesAiUnavailable() {
        server.enqueue(new MockResponse().setBody(OK_BODY).setHeadersDelay(3, TimeUnit.SECONDS));
        server.enqueue(new MockResponse().setBody(OK_BODY).setHeadersDelay(3, TimeUnit.SECONDS));
        assertThatThrownBy(() -> client.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void missingApiKeyFailsWithoutCalling() {
        CvfitProperties props = new CvfitProperties(
                new CvfitProperties.Ai("m", server.url("/").toString(), 1, 2),
                List.of(), List.of(), new CvfitProperties.Rate(10, 30, 30));
        AiClient noKey = new ClaudeAiClient(WebClient.create(), props, Duration.ZERO);
        assertThatThrownBy(() -> noKey.complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.API_KEY_REQUIRED);
        assertThat(server.getRequestCount()).isZero();
    }
}
