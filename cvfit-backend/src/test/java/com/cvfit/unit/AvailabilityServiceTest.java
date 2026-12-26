package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.client.AiClient;
import com.cvfit.client.AiPrompt;
import com.cvfit.config.GeminiProperties;
import com.cvfit.config.OptionsProperties;
import com.cvfit.dto.AnalysisOption;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.options.AvailabilityService;
import com.cvfit.options.OptionCatalog;
import com.cvfit.support.FakeAiClient;
import com.cvfit.support.FakeRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class AvailabilityServiceTest {

    static class MutableClock extends Clock {
        Instant now = Instant.parse("2026-12-02T10:00:00Z");

        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    private final OptionCatalog catalog = new OptionCatalog(
            new OptionsProperties(List.of("claude", "local", "manual"), "local"),
            new GeminiProperties("g", "http://g", 60, true), null);

    private static AnalysisOption find(List<AnalysisOption> list, AnalysisOptionId id) {
        return list.stream().filter(o -> o.id() == id).findFirst().orElseThrow();
    }

    @Test
    void unreachableOptionGreyedOutAndDefaultMoves() {
        FakeAiClient claude = new FakeAiClient().withProviderId("CLAUDE");
        FakeAiClient ollama = new FakeAiClient().withProviderId("OLLAMA").reachable(false);
        FakeRegistry registry = new FakeRegistry(claude).override("OLLAMA", ollama);
        List<AnalysisOption> options = new AvailabilityService(catalog, registry, new MutableClock()).options();

        assertThat(options).extracting(AnalysisOption::id)
                .containsExactly(AnalysisOptionId.CLAUDE, AnalysisOptionId.LOCAL, AnalysisOptionId.MANUAL);
        AnalysisOption local = find(options, AnalysisOptionId.LOCAL);
        assertThat(local.available()).isFalse();
        assertThat(local.unavailableReason()).isNotBlank();
        assertThat(local.isDefault()).isFalse();
        assertThat(find(options, AnalysisOptionId.CLAUDE).isDefault()).isTrue();
        assertThat(find(options, AnalysisOptionId.MANUAL).available()).isTrue();
        assertThat(options).filteredOn(AnalysisOption::isDefault).hasSize(1);
    }

    @Test
    void slowCheckCountsAsUnavailable() {
        AiClient slow = new AiClient() {
            @Override public String complete(AiPrompt p) { return ""; }
            @Override public String providerId() { return "OLLAMA"; }
            @Override public boolean isReachable() {
                try {
                    Thread.sleep(Duration.ofSeconds(7).toMillis());
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return true;
            }
        };
        FakeRegistry registry = new FakeRegistry(new FakeAiClient()).override("OLLAMA", slow);
        long start = System.nanoTime();
        List<AnalysisOption> options = new AvailabilityService(catalog, registry, new MutableClock()).options();
        assertThat(find(options, AnalysisOptionId.LOCAL).available()).isFalse();
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(7));
    }

    @Test
    void warmUpRepeatsFailedChecksButNotForever() {
        AtomicInteger calls = new AtomicInteger();
        AiClient slowStart = new AiClient() {
            @Override public String complete(AiPrompt p) { return ""; }
            @Override public boolean isReachable() { return calls.incrementAndGet() > 2; }
        };
        AvailabilityService service = new AvailabilityService(catalog, new FakeRegistry(new FakeAiClient().withProviderId("CLAUDE"))
                .override("OLLAMA", slowStart), new MutableClock());
        service.warmUp();
        assertThat(find(service.options(), AnalysisOptionId.LOCAL).available()).isTrue();
        assertThat(calls.get()).isEqualTo(3);

        calls.set(-100);
        service.refresh();
        service.warmUp();
        assertThat(calls.get()).isEqualTo(-96);
    }

    @Test
    void resultsCachedFor30Seconds() {
        AtomicInteger calls = new AtomicInteger();
        AiClient counting = new AiClient() {
            @Override public String complete(AiPrompt p) { return ""; }
            @Override public boolean isReachable() { calls.incrementAndGet(); return true; }
        };
        MutableClock clock = new MutableClock();
        AvailabilityService service = new AvailabilityService(catalog, new FakeRegistry(new FakeAiClient())
                .override("CLAUDE", counting).override("OLLAMA", counting), clock);
        service.options();
        service.options();
        assertThat(calls.get()).isEqualTo(2);
        clock.now = clock.now.plusSeconds(31);
        service.options();
        assertThat(calls.get()).isEqualTo(4);
    }
}
