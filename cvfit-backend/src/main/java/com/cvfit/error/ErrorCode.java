package com.cvfit.error;

import org.springframework.http.HttpStatus;

/**
 * Stable error codes exposed in RFC 7807 responses (contracts/openapi.yaml, Principle VII).
 * Messages are plain language with a next step and never contain user content.
 */
public enum ErrorCode {

    CV_FILE_MISSING(HttpStatus.BAD_REQUEST, "Missing CV",
            "Please choose your CV file (PDF or Word .docx) before analyzing."),
    CONSENT_REQUIRED(HttpStatus.BAD_REQUEST, "Consent required",
            "Please confirm that your CV may be sent to our AI service for this analysis."),
    JOB_DESCRIPTION_EMPTY(HttpStatus.BAD_REQUEST, "Job description missing",
            "Please paste the job description you want to match your CV against."),
    JOB_DESCRIPTION_TOO_SHORT(HttpStatus.BAD_REQUEST, "Job description too short",
            "The job description must be at least 100 characters. Paste the full vacancy text."),
    JOB_DESCRIPTION_TOO_LONG(HttpStatus.BAD_REQUEST, "Job description too long",
            "The job description can be at most 15,000 characters. Remove unrelated text and try again."),
    INVALID_INTRO_REQUEST(HttpStatus.BAD_REQUEST, "Invalid intro request",
            "We couldn't regenerate the intro from this request. Run the analysis again and retry."),
    FILE_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE, "File too large",
            "Your CV file is larger than 5 MB. Save a smaller version (e.g., without images) and try again."),
    UNSUPPORTED_FORMAT(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Unsupported file format",
            "Only PDF and Word (.docx) files are supported. Save your CV in one of these formats and try again."),
    UNREADABLE_FILE(HttpStatus.UNPROCESSABLE_ENTITY, "Unreadable file",
            "We couldn't open your CV. It may be damaged or password-protected. Save an unprotected copy and try again."),
    EMPTY_CV_TEXT(HttpStatus.UNPROCESSABLE_ENTITY, "No readable text in CV",
            "We couldn't read any text in your CV. If it's a scanned document, upload a text-based PDF or a Word (.docx) file."),
    NOT_LATEX(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Not a LaTeX file",
            "Upload your CV's .tex source file, saved as UTF-8 text."),
    LATEX_NO_CV_CONTENT(HttpStatus.UNPROCESSABLE_ENTITY, "No CV content found",
            "We couldn't find CV text in this file. Upload the .tex file that contains your CV sections."),
    LATEX_UNSAFE_TO_EDIT(HttpStatus.UNPROCESSABLE_ENTITY, "File can't be edited safely",
            "We couldn't safely edit this file (for example, unbalanced braces). Make sure it compiles, then try again."),
    OPTION_NOT_ENABLED(HttpStatus.BAD_REQUEST, "Option not available",
            "This analysis option isn't available. Please choose another option."),
    TRAINING_CONSENT_REQUIRED(HttpStatus.BAD_REQUEST, "Additional consent required",
            "This option requires your consent that the provider may use your content to improve its products."),
    API_KEY_REQUIRED(HttpStatus.BAD_REQUEST, "API key missing",
            "Please enter your own API key for this AI, or choose another option."),
    API_KEY_INVALID(HttpStatus.BAD_REQUEST, "API key not accepted",
            "The AI service didn't accept your API key. Check the key and try again."),
    MANUAL_ANSWER_EMPTY(HttpStatus.BAD_REQUEST, "Answer missing",
            "Please paste your AI's answer before submitting."),
    MANUAL_ANSWER_TOO_LONG(HttpStatus.BAD_REQUEST, "Answer too long",
            "The pasted answer is longer than 100,000 characters. Paste only the AI's JSON answer."),
    MANUAL_ANSWER_INVALID(HttpStatus.UNPROCESSABLE_ENTITY, "Answer not recognised",
            "We couldn't read the pasted answer. Copy the AI's entire answer, including the opening { and closing }, and try again."),
    INVALID_JOB_SEARCH_REQUEST(HttpStatus.BAD_REQUEST, "Invalid job search request",
            "We couldn't continue this job search. Start the search again."),
    JOB_SEARCH_BOARD_DISABLED(HttpStatus.BAD_REQUEST, "Job board not available",
            "This job board isn't available on this server. Please choose another board."),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "Too many requests",
            "You've reached the limit for now. Please wait and try again later."),
    AI_ACCOUNT_LIMIT(HttpStatus.TOO_MANY_REQUESTS, "AI account limit reached",
            "Your AI account has no credit left or has reached its limit. Check your account, or try again later."),
    AI_INVALID_OUTPUT(HttpStatus.BAD_GATEWAY, "Analysis failed",
            "We couldn't produce a reliable result this time. Please try again."),
    AI_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "Service busy",
            "Our analysis service is busy or unavailable right now. Please try again in a moment.");

    private final HttpStatus status;
    private final String title;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String title, String defaultMessage) {
        this.status = status;
        this.title = title;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() {
        return status;
    }

    public String title() {
        return title;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
