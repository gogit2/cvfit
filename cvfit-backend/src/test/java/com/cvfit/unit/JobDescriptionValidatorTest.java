package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.service.JobDescriptionValidator;
import org.junit.jupiter.api.Test;

class JobDescriptionValidatorTest {

    private final JobDescriptionValidator validator = new JobDescriptionValidator();

    @Test
    void blankIsEmpty() {
        assertCode(null, ErrorCode.JOB_DESCRIPTION_EMPTY);
        assertCode("   \n\t ", ErrorCode.JOB_DESCRIPTION_EMPTY);
    }

    @Test
    void tooShort() {
        assertCode("x".repeat(99), ErrorCode.JOB_DESCRIPTION_TOO_SHORT);
        assertCode("  " + "x".repeat(99) + "   ", ErrorCode.JOB_DESCRIPTION_TOO_SHORT);
    }

    @Test
    void tooLong() {
        assertCode("x".repeat(15_001), ErrorCode.JOB_DESCRIPTION_TOO_LONG);
    }

    @Test
    void boundariesAccepted() {
        assertThat(validator.validate("x".repeat(100))).hasSize(100);
        assertThat(validator.validate("  " + "x".repeat(15_000) + "  ")).hasSize(15_000);
    }

    private void assertCode(String jd, ErrorCode code) {
        assertThatThrownBy(() -> validator.validate(jd))
                .isInstanceOf(CvfitException.class)
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(code);
    }
}
