package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.ManualAnswer;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.manual.ManualAnswerParser;
import com.cvfit.service.IntroValidator;
import com.cvfit.service.MatchValidator;
import com.cvfit.support.Fixtures;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class ManualAnswerParserTest {

    private final IntroValidator iv = new IntroValidator();
    private final ManualAnswerParser parser = new ManualAnswerParser(
            Validation.buildDefaultValidatorFactory().getValidator(), new MatchValidator(iv), iv);

    @ParameterizedTest
    @ValueSource(strings = {"manual/answer-valid.json", "manual/answer-in-fences.txt", "manual/answer-with-prose.txt",
            "manual/answer-extra-score-field.json"})
    void acceptsValidAnswersInCommonShapes(String fixture) {
        ManualAnswer a = parser.parseAnalysis(Fixtures.text(fixture), IntroOptions.DEFAULT);
        assertThat(a.jobProfile().requirements()).hasSize(5);
        assertThat(a.assessments()).hasSize(5);
    }

    @ParameterizedTest
    @CsvSource({
            "manual/answer-two-objects.txt, NOT_JSON",
            "manual/answer-prose-only.txt, NOT_JSON",
            "manual/answer-missing-fields.json, MISSING_FIELDS",
            "manual/answer-unknown-requirement.json, UNKNOWN_REQUIREMENT",
            "manual/answer-missing-assessment.json, INCOMPLETE_ASSESSMENTS",
            "manual/answer-wrong-intro-lines.json, INTRO_LINES"})
    void rejectsInvalidAnswersWithReason(String fixture, String reason) {
        assertThatThrownBy(() -> parser.parseAnalysis(Fixtures.text(fixture), IntroOptions.DEFAULT))
                .isInstanceOf(CvfitException.class)
                .satisfies(e -> {
                    assertThat(((CvfitException) e).code()).isEqualTo(ErrorCode.MANUAL_ANSWER_INVALID);
                    assertThat(((CvfitException) e).reason()).isEqualTo(reason);
                });
    }

    @Test
    void truncatedJsonIsNotJson() {
        String full = Fixtures.text("manual/answer-valid.json");
        assertThatThrownBy(() -> parser.parseAnalysis(full.substring(0, full.length() / 2), IntroOptions.DEFAULT))
                .extracting(e -> ((CvfitException) e).reason()).isEqualTo("NOT_JSON");
    }

    @Test
    void sizeLimits() {
        assertThatThrownBy(() -> parser.parseAnalysis("   ", IntroOptions.DEFAULT))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.MANUAL_ANSWER_EMPTY);
        assertThatThrownBy(() -> parser.parseAnalysis("x".repeat(100_001), IntroOptions.DEFAULT))
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.MANUAL_ANSWER_TOO_LONG);
    }

    @Test
    void introAnswer() {
        IntroOptions two = new IntroOptions(null, 2, null, null);
        assertThat(parser.parseIntro(Fixtures.text("manual/intro-answer-valid.txt"), two).text()).contains("\n");
        assertThatThrownBy(() -> parser.parseIntro(Fixtures.text("manual/intro-answer-valid.txt"), IntroOptions.DEFAULT))
                .extracting(e -> ((CvfitException) e).reason()).isEqualTo("INTRO_LINES");
    }
}
