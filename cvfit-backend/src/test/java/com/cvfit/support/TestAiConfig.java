package com.cvfit.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Replaces the real AI client with {@link FakeAiClient} in integration tests (Principle V). */
@TestConfiguration
public class TestAiConfig {

    @Bean
    @Primary
    public FakeAiClient fakeAiClient() {
        return new FakeAiClient();
    }

    @Bean
    @Primary
    public FakeRegistry fakeRegistry(FakeAiClient fake) {
        return new FakeRegistry(fake);
    }
}
