package com.cvfit.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.config.GroqProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.support.LogCapture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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

class GroqAiClientTest {

    private static final String KEY = "gsk_TEST-SECRET-groq";
    private static final String PROMPT_TEXT = "PROMPT-CANARY-groq";

    @RegisterExtension
    final LogCapture logs = new LogCapture();

    private MockWebServer server;
    private final AiPrompt prompt = new AiPrompt("extract-v1", "system " + PROMPT_TEXT, "user " + PROMPT_TEXT, 0, 700);

    @BeforeEach
    void setUp() throws IOException {
        server = new MockWebServer();
        server.start();
    }

    @AfterEach
    void tearDown() throws IOException {
        server.shutdown();
    }

    private AiClient client(String effort) {
        GroqProperties props = new GroqProperties("open-model", server.url("/openai").toString(), 2, effort, 8000);
        return new GroqAiClient(GroqAiClient.buildWebClient(WebClient.builder(), props), props, Duration.ofMillis(10))
                .withKey(KEY);
    }

    private static MockResponse json(int status, String body) {
        return new MockResponse().setResponseCode(status).setHeader("Content-Type", "application/json").setBody(body);
    }

    private static MockResponse answer(String finishReason) {
        return json(200, """
                {"choices":[{"message":{"role":"assistant","reasoning":"hmm","content":"{\\"a\\":1}"},"finish_reason":"%s"}],
                 "usage":{"prompt_tokens":20,"completion_tokens":5}}""".formatted(finishReason));
    }

    private static MockResponse error(int status, String code) {
        return json(status, "{\"error\":{\"message\":\"for org_SECRET " + PROMPT_TEXT + "\",\"type\":\"t\",\"code\":\"" + code + "\"}}");
    }

    private void assertFails(AiPrompt p, ErrorCode code, int requests) {
        assertThatThrownBy(() -> client("low").complete(p))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(code);
        assertThat(server.getRequestCount()).isEqualTo(requests);
        logs.assertNotContains(KEY, PROMPT_TEXT, "org_SECRET");
    }

    private JsonNode sentBody() throws Exception {
        return new ObjectMapper().readTree(server.takeRequest(1, TimeUnit.SECONDS).getBody().readUtf8());
    }

    @Test
    void sendsChatInJsonModeWithTheUsersKey() throws Exception {
        server.enqueue(answer("stop"));
        assertThat(client("low").complete(prompt)).isEqualTo("{\"a\":1}");
        RecordedRequest req = server.takeRequest(1, TimeUnit.SECONDS);
        assertThat(req.getPath()).isEqualTo("/openai/v1/chat/completions");
        assertThat(req.getHeader("Authorization")).isEqualTo("Bearer " + KEY);
        JsonNode body = new ObjectMapper().readTree(req.getBody().readUtf8());
        assertThat(body.path("model").asText()).isEqualTo("open-model");
        assertThat(body.path("messages").path(0).path("role").asText()).isEqualTo("system");
        assertThat(body.path("messages").path(1).path("content").asText()).isEqualTo("user " + PROMPT_TEXT);
        assertThat(body.path("response_format").path("type").asText()).isEqualTo("json_object");
        assertThat(body.path("reasoning_effort").asText()).isEqualTo("low");
        assertThat(body.path("max_completion_tokens").asInt()).isEqualTo(2700);
        logs.assertNotContains(KEY, PROMPT_TEXT);
    }

    @Test
    void emptyEffortIsNotSent() throws Exception {
        server.enqueue(answer("stop"));
        client("").complete(prompt);
        assertThat(sentBody().has("reasoning_effort")).isFalse();
    }

    @Test
    void answerIsCappedToTheTokensPerMinute() throws Exception {
        server.enqueue(answer("stop"));
        client("low").complete(new AiPrompt("match-v1", "", "x".repeat(12_000), 0, 6000));
        assertThat(sentBody().path("max_completion_tokens").asInt()).isEqualTo(4000);
    }

    @Test
    void cutAnswerIsTheAccountLimitOnlyWhenItWasCapped() {
        server.enqueue(answer("length"));
        assertFails(prompt, ErrorCode.AI_INVALID_OUTPUT, 1);
        server.enqueue(answer("length"));
        assertFails(new AiPrompt("power-rewrite-v1", "", "x", 0, 12_000), ErrorCode.AI_ACCOUNT_LIMIT, 2);
    }

    @Test
    void waitsAsLongAsGroqAsksThenRetries() {
        server.enqueue(error(429, "rate_limit_exceeded").setHeader("retry-after", "0.4"));
        server.enqueue(answer("stop"));
        long start = System.nanoTime();
        assertThat(client("low").complete(prompt)).isEqualTo("{\"a\":1}");
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isGreaterThanOrEqualTo(Duration.ofMillis(400));
    }

    @Test
    void longWaitFailsAtOnce() {
        server.enqueue(error(429, "rate_limit_exceeded").setHeader("retry-after", "3600"));
        assertFails(prompt, ErrorCode.AI_ACCOUNT_LIMIT, 1);
    }

    @Test
    void stillLimitedAfterTheRetry() {
        server.enqueue(error(429, "rate_limit_exceeded"));
        server.enqueue(error(429, "rate_limit_exceeded"));
        assertFails(prompt, ErrorCode.AI_ACCOUNT_LIMIT, 2);
        assertThat(String.join("\n", logs.lines())).contains("rate_limit_exceeded");
    }

    @Test
    void tooLargeIsTheAccountLimitWithoutRetry() {
        server.enqueue(error(413, "rate_limit_exceeded"));
        assertFails(prompt, ErrorCode.AI_ACCOUNT_LIMIT, 1);
    }

    @Test
    void wrongKeyIsReportedWithoutRetry() {
        server.enqueue(error(401, "invalid_api_key"));
        assertFails(prompt, ErrorCode.API_KEY_INVALID, 1);
    }

    @Test
    void brokenJsonIsRetriedOnceThenInvalidOutput() {
        server.enqueue(error(400, "json_validate_failed"));
        server.enqueue(error(400, "json_validate_failed"));
        assertFails(prompt, ErrorCode.AI_INVALID_OUTPUT, 2);
    }

    @Test
    void otherBadRequestNotRetried() {
        server.enqueue(error(400, "model_not_found"));
        assertFails(prompt, ErrorCode.AI_UNAVAILABLE, 1);
    }

    @Test
    void serverErrorThenSuccess() {
        server.enqueue(new MockResponse().setResponseCode(503));
        server.enqueue(answer("stop"));
        assertThat(client("low").complete(prompt)).isEqualTo("{\"a\":1}");
    }

    @Test
    void emptyAnswerIsInvalidOutput() {
        server.enqueue(json(200, "{\"choices\":[]}"));
        assertFails(prompt, ErrorCode.AI_INVALID_OUTPUT, 1);
    }

    @Test
    void reachability() throws InterruptedException {
        server.enqueue(new MockResponse().setResponseCode(401)); // no key sent, but the service is up
        assertThat(client("low").isReachable()).isTrue();
        assertThat(server.takeRequest(1, TimeUnit.SECONDS).getPath()).isEqualTo("/openai/v1/models");
        server.enqueue(new MockResponse().setResponseCode(503));
        assertThat(client("low").isReachable()).isFalse();
    }

    @Test
    void withoutAKeyNothingIsCalled() {
        assertThatThrownBy(() -> client("low").withKey(null).complete(prompt))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.API_KEY_REQUIRED);
        assertThat(server.getRequestCount()).isZero();
    }
}
