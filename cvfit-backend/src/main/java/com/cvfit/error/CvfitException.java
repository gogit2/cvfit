package com.cvfit.error;

/**
 * Application exception carrying a stable {@link ErrorCode}.
 * The message MUST never contain CV, job description or AI content (Principle II).
 */
public class CvfitException extends RuntimeException {

    private final ErrorCode code;
    private final Integer retryAfterSeconds;
    private String option;
    private String reason;

    public CvfitException(ErrorCode code) {
        this(code, null, null);
    }

    public CvfitException(ErrorCode code, Integer retryAfterSeconds) {
        this(code, retryAfterSeconds, null);
    }

    public CvfitException(ErrorCode code, Integer retryAfterSeconds, Throwable cause) {
        super(code.name(), cause, false, false);
        this.code = code;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public ErrorCode code() {
        return code;
    }

    public Integer retryAfterSeconds() {
        return retryAfterSeconds;
    }

    /** Which analysis option failed (e.g., "LOCAL"); shown so the user can choose another. */
    public String option() {
        return option;
    }

    public CvfitException withOption(String option) {
        this.option = option;
        return this;
    }

    /** Machine-readable sub-reason, e.g. for MANUAL_ANSWER_INVALID (no user content). */
    public String reason() {
        return reason;
    }

    public CvfitException withReason(String reason) {
        this.reason = reason;
        return this;
    }
}
