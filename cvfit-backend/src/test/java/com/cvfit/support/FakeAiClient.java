package com.cvfit.support;

import com.cvfit.client.AiClient;
import com.cvfit.client.AiPrompt;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/** Scripted {@link AiClient} test double: responses (or exceptions) queued per prompt ID. */
public class FakeAiClient implements AiClient {

    private final Map<String, Deque<Supplier<String>>> scripts = new ConcurrentHashMap<>();
    private final List<AiPrompt> received = new ArrayList<>();
    private volatile boolean reachable = true;
    private volatile String providerId = "FAKE";

    public FakeAiClient respond(String promptId, String... responses) {
        for (String r : responses) {
            queue(promptId).add(() -> r);
        }
        return this;
    }

    public FakeAiClient fail(String promptId, RuntimeException ex) {
        queue(promptId).add(() -> {
            throw ex;
        });
        return this;
    }

    public FakeAiClient respondWithFixture(String promptId, String... fixturePaths) {
        for (String p : fixturePaths) {
            String content = Fixtures.text(p);
            queue(promptId).add(() -> content);
        }
        return this;
    }

    @Override
    public synchronized String complete(AiPrompt prompt) {
        received.add(prompt);
        Deque<Supplier<String>> q = scripts.get(prompt.promptId());
        if (q == null || q.isEmpty()) {
            throw new IllegalStateException("No scripted AI response for prompt " + prompt.promptId());
        }
        return q.poll().get();
    }

    @Override
    public String providerId() {
        return providerId;
    }

    public FakeAiClient withProviderId(String id) {
        this.providerId = id;
        return this;
    }

    @Override
    public boolean isReachable() {
        return reachable;
    }

    public FakeAiClient reachable(boolean value) {
        this.reachable = value;
        return this;
    }

    public synchronized List<AiPrompt> received() {
        return List.copyOf(received);
    }

    public synchronized List<AiPrompt> received(String promptId) {
        return received.stream().filter(p -> p.promptId().equals(promptId)).toList();
    }

    public synchronized void reset() {
        scripts.clear();
        received.clear();
        reachable = true;
    }

    private Deque<Supplier<String>> queue(String promptId) {
        return scripts.computeIfAbsent(promptId, k -> new ArrayDeque<>());
    }
}
