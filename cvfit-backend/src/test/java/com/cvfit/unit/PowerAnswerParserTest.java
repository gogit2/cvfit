package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.dto.power.ai.PowerManualAnswer;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.power.PowerAnswerParser;
import com.cvfit.support.Fixtures;
import jakarta.validation.Validation;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

class PowerAnswerParserTest {

    private final PowerAnswerParser parser =
            new PowerAnswerParser(Validation.buildDefaultValidatorFactory().getValidator());
    private final String valid = Fixtures.text("power/manual-answer-valid.json");

    @Test
    void parsesAnswerWrappedInFencesAndChatter() {
        PowerManualAnswer a = parser.parse("Sure! Here is the JSON:\n```json\n" + valid + "\n```\nLet me know.");
        assertThat(a.requirements()).hasSize(6);
        assertThat(a.rewrite().edits()).hasSize(3);
        assertThat(a.rewrite().reorders()).hasSize(1);
    }

    @Test
    void parsesBareObjectWithChatterAround() {
        assertThat(parser.parse("Result: " + valid + " -- done").requirements()).hasSize(6);
    }

    @Test
    void toleratesUnknownFields() {
        String extra = valid.replaceFirst("\\{", "{\"model\": \"x\", ");
        assertThat(parser.parse(extra).requirements()).hasSize(6);
    }

    @Test
    void rejectsMissingFields() {
        expect(() -> parser.parse("{\"edits\": [], \"reorders\": []}"), ErrorCode.MANUAL_ANSWER_INVALID, "MISSING_FIELDS");
        String noRequirements = valid.replaceFirst("\"requirements\"", "\"reqs\"");
        expect(() -> parser.parse(noRequirements), ErrorCode.MANUAL_ANSWER_INVALID, "MISSING_FIELDS");
    }

    @Test
    void rejectsDuplicateRequirementIds() {
        String dup = valid.replace("\"id\": \"R2\"", "\"id\": \"R1\"");
        expect(() -> parser.parse(dup), ErrorCode.MANUAL_ANSWER_INVALID, "MISSING_FIELDS");
    }

    @Test
    void rejectsNonJsonEmptyAndTooLong() {
        expect(() -> parser.parse("I can't do that."), ErrorCode.MANUAL_ANSWER_INVALID, "NOT_JSON");
        expect(() -> parser.parse("{ broken"), ErrorCode.MANUAL_ANSWER_INVALID, "NOT_JSON");
        expect(() -> parser.parse(""), ErrorCode.MANUAL_ANSWER_EMPTY, null);
        expect(() -> parser.parse(null), ErrorCode.MANUAL_ANSWER_EMPTY, null);
        expect(() -> parser.parse("x".repeat(100_001)), ErrorCode.MANUAL_ANSWER_TOO_LONG, null);
    }

    private static void expect(ThrowingCallable call, ErrorCode code, String reason) {
        assertThatThrownBy(call).isInstanceOfSatisfying(CvfitException.class, e -> {
            assertThat(e.code()).isEqualTo(code);
            if (reason != null) {
                assertThat(e.reason()).isEqualTo(reason);
            }
        });
    }
}
