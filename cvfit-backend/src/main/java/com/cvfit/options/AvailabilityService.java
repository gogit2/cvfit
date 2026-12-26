package com.cvfit.options;

import com.cvfit.client.AiClient;
import com.cvfit.client.AiClientRegistry;
import com.cvfit.dto.AnalysisOption;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Checks whether each enabled server-side option is reachable (FR-003a, research R3): checks run in
 * parallel, each limited to 5 s, and results are cached for 30 s.
 */
@Service
public class AvailabilityService {

    static final Duration CHECK_TIMEOUT = Duration.ofSeconds(5);
    static final Duration CACHE_TTL = Duration.ofSeconds(30);
    static final int WARM_UP_CHECKS = 4;
    static final String UNAVAILABLE_REASON = "Currently unavailable. Please choose another option.";
    private static final Logger log = LoggerFactory.getLogger(AvailabilityService.class);

    private final OptionCatalog catalog;
    private final AiClientRegistry registry;
    private final Clock clock;
    private final Map<AnalysisOptionId, Boolean> cache = new EnumMap<>(AnalysisOptionId.class);
    private Instant cachedAt = Instant.MIN;

    @Autowired
    public AvailabilityService(OptionCatalog catalog, AiClientRegistry registry) {
        this(catalog, registry, Clock.systemUTC());
    }

    public AvailabilityService(OptionCatalog catalog, AiClientRegistry registry, Clock clock) {
        this.catalog = catalog;
        this.registry = registry;
        this.clock = clock;
    }

    public synchronized List<AnalysisOption> options() {
        Map<AnalysisOptionId, Boolean> reachable = availability();
        AnalysisOptionId def = catalog.defaultOption();
        if (def == null || !reachable.getOrDefault(def, false)) {
            def = catalog.enabled().stream().filter(id -> reachable.getOrDefault(id, false)).findFirst().orElse(null);
        }
        List<AnalysisOption> result = new ArrayList<>();
        for (OptionCatalog.Meta m : catalog.enabledMeta()) {
            boolean available = reachable.getOrDefault(m.id(), false);
            result.add(new AnalysisOption(m.id(), m.name(), m.description(), m.id().kind(), m.recipient(),
                    m.requiresTrainingConsent(), m.id().needsUserKey(), available, available ? null : UNAVAILABLE_REASON,
                    m.id() == def));
        }
        return result;
    }

    private Map<AnalysisOptionId, Boolean> availability() {
        Instant now = clock.instant();
        if (Duration.between(cachedAt, now).compareTo(CACHE_TTL) < 0) {
            return cache;
        }
        Map<AnalysisOptionId, CompletableFuture<Boolean>> checks = new EnumMap<>(AnalysisOptionId.class);
        for (AnalysisOptionId id : catalog.enabled()) {
            if (id.kind() == AnalysisOptionId.Kind.MANUAL) {
                checks.put(id, CompletableFuture.completedFuture(true));
            } else {
                AiClient client = registry.forProvider(id.provider());
                checks.put(id, client == null ? CompletableFuture.completedFuture(false)
                        : CompletableFuture.supplyAsync(client::isReachable)
                                .completeOnTimeout(false, CHECK_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)
                                .exceptionally(e -> false));
            }
        }
        cache.clear();
        checks.forEach((id, f) -> cache.put(id, f.join()));
        cachedAt = now;
        log.info("Option availability refreshed: {}", cache);
        return cache;
    }

    /**
     * First checks at startup. On a small CPU the first secure connections can take longer than the limit,
     * so failed checks are repeated a few times.
     */
    public synchronized void warmUp() {
        for (int i = 1; i < WARM_UP_CHECKS && availability().containsValue(false); i++) {
            refresh();
        }
        availability();
    }

    /** Forces the next call to re-check providers (tests, or after config changes). */
    public synchronized void refresh() {
        cachedAt = Instant.MIN;
    }

    /** True if the option was reachable at the last check (used for server-side guards). */
    public synchronized boolean isAvailable(AnalysisOptionId id) {
        return availability().getOrDefault(id, false);
    }
}
