package com.cvfit.support;

import com.cvfit.client.AiClient;
import com.cvfit.client.AiClientRegistry;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Registry that routes every provider to one FakeAiClient, unless a provider is overridden. */
public class FakeRegistry extends AiClientRegistry {

    private final FakeAiClient fallback;
    private final Map<String, AiClient> overrides = new ConcurrentHashMap<>();
    private final Map<String, String> lastProvider = new ConcurrentHashMap<>();

    public FakeRegistry(FakeAiClient fallback) {
        super(List.of());
        this.fallback = fallback;
    }

    public FakeRegistry override(String providerId, AiClient client) {
        overrides.put(providerId, client);
        return this;
    }

    public void clearOverrides() {
        overrides.clear();
        lastProvider.clear();
    }

    /** Provider id most recently resolved (to assert routing). */
    public String lastProvider() {
        return lastProvider.get("last");
    }

    @Override
    public AiClient forProvider(String providerId) {
        lastProvider.put("last", providerId);
        return overrides.getOrDefault(providerId, fallback);
    }
}
