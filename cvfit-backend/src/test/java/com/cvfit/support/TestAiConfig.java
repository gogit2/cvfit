package com.cvfit.support;

import com.cvfit.client.UserApiKey;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcBuilderCustomizer;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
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

    /** Every test request carries a user key unless it sets the header itself. */
    @Bean
    public MockMvcBuilderCustomizer userKeyHeader() {
        return builder -> builder.defaultRequest(MockMvcRequestBuilders.get("/").header(UserApiKey.HEADER, UserKey.VALUE));
    }

    @Bean
    @Primary
    public FakeRegistry fakeRegistry(FakeAiClient fake) {
        return new FakeRegistry(fake);
    }
}
