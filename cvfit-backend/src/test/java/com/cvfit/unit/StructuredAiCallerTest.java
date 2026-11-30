package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.client.AiPrompt;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.CvfitProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.support.FakeAiClient;
import jakarta.validation.Validation;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class StructuredAiCallerTest {

    record Sample(@NotBlank @Size(max = 10) String name) {
    }

    private final AiPrompt prompt = new AiPrompt("p", "sys", "user", 0, 100);
    private FakeAiClient ai;
    private StructuredAiCaller caller;

    @BeforeEach
    void setUp() {
        ai = new FakeAiClient();
        CvfitProperties props = new CvfitProperties(
                new CvfitProperties.Ai("m", "k", "http://x", 5, 2), List.of(), List.of(),
                new CvfitProperties.Rate(10, 30, 30));
        caller = new StructuredAiCaller(Validation.buildDefaultValidatorFactory().getValidator(), props);
    }

    @Test
    void validOnFirstTry() {
        ai.respond("p", "{\"name\":\"ok\"}");
        assertThat(caller.call(ai, prompt, Sample.class, null).name()).isEqualTo("ok");
        assertThat(ai.received()).hasSize(1);
    }

    @Test
    void invalidThenValidRetriesWithCorrectionNote() {
        ai.respond("p", "not json", "{\"name\":\"ok\"}");
        assertThat(caller.call(ai, prompt, Sample.class, null).name()).isEqualTo("ok");
        assertThat(ai.received()).hasSize(2);
        assertThat(ai.received().get(1).user()).startsWith("user").contains("Your previous output was invalid");
    }

    @Test
    void threeInvalidOutputsFail() {
        ai.respond("p", "x", "{\"name\":\"\"}", "{\"name\":\"far too long name\"}");
        assertThatThrownBy(() -> caller.call(ai, prompt, Sample.class, null))
                .isInstanceOf(CvfitException.class)
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_INVALID_OUTPUT);
        assertThat(ai.received()).hasSize(3);
    }

    @Test
    void unknownPropertyIsInvalid() {
        ai.respond("p", "{\"name\":\"a\",\"score\":100}", "{\"name\":\"a\"}");
        assertThat(caller.call(ai, prompt, Sample.class, null).name()).isEqualTo("a");
        assertThat(ai.received()).hasSize(2);
    }

    @Test
    void fencedJsonAccepted() {
        ai.respond("p", "```json\n{\"name\":\"ok\"}\n```");
        assertThat(caller.call(ai, prompt, Sample.class, null).name()).isEqualTo("ok");
    }

    @Test
    void extraValidationTriggersRetry() {
        ai.respond("p", "{\"name\":\"bad\"}", "{\"name\":\"good\"}");
        Sample s = caller.call(ai, prompt, Sample.class, v -> v.name().equals("bad") ? "name rejected" : null);
        assertThat(s.name()).isEqualTo("good");
        assertThat(ai.received().get(1).user()).contains("name rejected");
    }

    @Test
    void transportFailurePropagates() {
        ai.fail("p", new CvfitException(ErrorCode.AI_UNAVAILABLE));
        assertThatThrownBy(() -> caller.call(ai, prompt, Sample.class, null))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.AI_UNAVAILABLE);
    }
}
