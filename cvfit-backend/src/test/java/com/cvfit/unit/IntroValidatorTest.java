package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.dto.IntroFormat;
import com.cvfit.dto.IntroLanguage;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.Tone;
import com.cvfit.service.IntroValidator;
import org.junit.jupiter.api.Test;

class IntroValidatorTest {

    private final IntroValidator validator = new IntroValidator();
    private final IntroOptions two = new IntroOptions(Tone.FRIENDLY, 2, IntroLanguage.EN, IntroFormat.COVER_NOTE);

    @Test
    void emptyInvalid() {
        assertThat(validator.violation("  ", IntroOptions.DEFAULT)).isNotNull();
        assertThat(validator.violation(null, IntroOptions.DEFAULT)).isNotNull();
    }

    @Test
    void tooLongInvalid() {
        assertThat(validator.violation("a".repeat(901), IntroOptions.DEFAULT)).contains("900");
    }

    @Test
    void lineCountMustMatch() {
        assertThat(validator.violation("one\ntwo\nthree", two)).contains("exactly 2");
        assertThat(validator.violation("one\ntwo", two)).isNull();
        assertThat(validator.violation("a\nb\nc\nd", IntroOptions.DEFAULT)).isNull();
    }

    @Test
    void trailingAndBlankLinesIgnored() {
        assertThat(validator.violation("one\n\ntwo\n\n", two)).isNull();
        assertThat(validator.clean("  one \n\n two  \n")).isEqualTo("one\ntwo");
    }

    @Test
    void defaultsAreFormalFourLinesEnglishEmail() {
        IntroOptions o = new IntroOptions(null, null, null, null);
        assertThat(o).isEqualTo(IntroOptions.DEFAULT);
        assertThat(o.isLinesValid()).isTrue();
        assertThat(new IntroOptions(null, 3, null, null).isLinesValid()).isFalse();
    }
}
