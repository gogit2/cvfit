package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.error.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @ParameterizedTest
    @EnumSource(ErrorCode.class)
    void everyCodeMapsToStatusCodeAndMessage(ErrorCode code) {
        ResponseEntity<ProblemDetail> r = handler.handle(new CvfitException(code));
        assertThat(r.getStatusCode()).isEqualTo(code.status());
        assertThat(r.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_PROBLEM_JSON);
        assertThat(r.getBody().getProperties()).containsEntry("code", code.name());
        assertThat(r.getBody().getDetail()).isEqualTo(code.defaultMessage()).isNotBlank();
    }

    @Test
    void rateLimitCarriesRetryAfter() {
        ResponseEntity<ProblemDetail> r = handler.handle(new CvfitException(ErrorCode.RATE_LIMITED, 120));
        assertThat(r.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)).isEqualTo("120");
        assertThat(r.getBody().getProperties()).containsEntry("retryAfterSeconds", 120);
    }

    @Test
    void uploadLimitMapsToFileTooLarge() {
        ResponseEntity<ProblemDetail> r = handler.handleTooLarge(new MaxUploadSizeExceededException(5));
        assertThat(r.getStatusCode().value()).isEqualTo(413);
        assertThat(r.getBody().getProperties()).containsEntry("code", "FILE_TOO_LARGE");
    }

    @Test
    void unexpectedErrorIsGeneric() {
        ResponseEntity<ProblemDetail> r = handler.handleUnexpected(new IllegalStateException("secret CV text"));
        assertThat(r.getStatusCode().value()).isEqualTo(500);
        assertThat(r.getBody().getDetail()).doesNotContain("secret");
    }
}
