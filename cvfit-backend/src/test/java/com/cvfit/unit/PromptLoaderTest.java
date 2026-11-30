package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PromptLoaderTest {

    @Test
    void splitsSectionsAndSubstitutes() {
        PromptLoader loader = new PromptLoader(List.of("test-v1"));
        AiPrompt p = loader.build("test-v1", Map.of("name", "Sam", "data", "x"), 0.5, 100);
        assertThat(p.system()).isEqualTo("You are a test. Rule for Sam.");
        assertThat(p.user()).isEqualTo("<data>x</data>");
        assertThat(p.temperature()).isEqualTo(0.5);
    }

    @Test
    void doesNotExpandPlaceholdersInsideValues() {
        PromptLoader loader = new PromptLoader(List.of("test-v1"));
        AiPrompt p = loader.build("test-v1", Map.of("name", "A", "data", "{{name}}"), 0, 10);
        assertThat(p.user()).isEqualTo("<data>{{name}}</data>");
    }

    @Test
    void missingVariableFails() {
        PromptLoader loader = new PromptLoader(List.of("test-v1"));
        assertThatThrownBy(() -> loader.build("test-v1", Map.of("name", "A"), 0, 10))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void missingFileFailsFast() {
        assertThatThrownBy(() -> new PromptLoader(List.of("does-not-exist")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void productionPromptsAllLoad() {
        PromptLoader loader = new PromptLoader();
        assertThat(loader).isNotNull();
    }
}
