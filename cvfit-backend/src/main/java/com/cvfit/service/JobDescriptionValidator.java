package com.cvfit.service;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import org.springframework.stereotype.Component;

/** Job description rules (FR-002): trimmed length 100–15,000; blank → JOB_DESCRIPTION_EMPTY. */
@Component
public class JobDescriptionValidator {

    public static final int MIN_LENGTH = 100;
    public static final int MAX_LENGTH = 15_000;

    /** @return the trimmed job description */
    public String validate(String jobDescription) {
        if (jobDescription == null || jobDescription.isBlank()) {
            throw new CvfitException(ErrorCode.JOB_DESCRIPTION_EMPTY);
        }
        String trimmed = jobDescription.strip();
        if (trimmed.length() < MIN_LENGTH) {
            throw new CvfitException(ErrorCode.JOB_DESCRIPTION_TOO_SHORT);
        }
        if (trimmed.length() > MAX_LENGTH) {
            throw new CvfitException(ErrorCode.JOB_DESCRIPTION_TOO_LONG);
        }
        return trimmed;
    }
}
