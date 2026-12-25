package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.client.AiClientRegistry;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.support.FakeAiClient;
import java.util.List;
import org.junit.jupiter.api.Test;

class AiClientRegistryTest {

    @org.junit.jupiter.api.extension.RegisterExtension
    final com.cvfit.support.UserKey userKey = new com.cvfit.support.UserKey();


    @Test
    void routesOptionsToProviders() {
        FakeAiClient claude = new FakeAiClient().withProviderId("CLAUDE");
        FakeAiClient ollama = new FakeAiClient().withProviderId("OLLAMA");
        AiClientRegistry registry = new AiClientRegistry(List.of(claude, ollama));
        assertThat(registry.forOption(AnalysisOptionId.CLAUDE)).isSameAs(claude);
        assertThat(registry.forOption(AnalysisOptionId.LOCAL)).isSameAs(ollama);
        assertThatThrownBy(() -> registry.forOption(AnalysisOptionId.GEMINI))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.OPTION_NOT_ENABLED);
        assertThatThrownBy(() -> registry.forOption(AnalysisOptionId.MANUAL))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.OPTION_NOT_ENABLED);
    }
}
