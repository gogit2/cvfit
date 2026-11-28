package com.cvfit.error;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

/**
 * Maps all failures to RFC 7807 responses with stable codes (Principle VII).
 * Never echoes user content, stack traces or provider details.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(CvfitException.class)
    public ResponseEntity<ProblemDetail> handle(CvfitException ex) {
        log.info("Request failed: code={} option={} reason={}", ex.code(), ex.option(), ex.reason());
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(ex.code().status())
                .contentType(MediaType.APPLICATION_PROBLEM_JSON);
        if (ex.retryAfterSeconds() != null) {
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.retryAfterSeconds()));
        }
        return builder.body(ProblemFactory.of(ex.code(), ex.retryAfterSeconds(), ex.option(), ex.reason()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ProblemDetail> handleTooLarge(MaxUploadSizeExceededException ex) {
        log.info("Request failed: code={}", ErrorCode.FILE_TOO_LARGE);
        return respond(ErrorCode.FILE_TOO_LARGE, null);
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ProblemDetail> handleMissingPart(MissingServletRequestPartException ex) {
        return respond(missingPartCode(ex.getRequestPartName()), null);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ProblemDetail> handleMissingParam(MissingServletRequestParameterException ex) {
        return respond(missingPartCode(ex.getParameterName()), null);
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<ProblemDetail> handleInvalidBody(Exception ex) {
        log.info("Request failed: code={} cause={}", ErrorCode.INVALID_INTRO_REQUEST, ex.getClass().getSimpleName());
        return respond(ErrorCode.INVALID_INTRO_REQUEST, null);
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ProblemDetail> handleMediaType(HttpMediaTypeNotSupportedException ex) {
        return respond(ErrorCode.UNSUPPORTED_FORMAT, null);
    }

    @ExceptionHandler(MultipartException.class)
    public ResponseEntity<ProblemDetail> handleMultipart(MultipartException ex) {
        // Size violations arrive as MaxUploadSizeExceededException (handled above);
        // any other multipart failure means no usable CV part was received.
        return respond(ErrorCode.CV_FILE_MISSING, null);
    }

    @ExceptionHandler({org.springframework.web.servlet.resource.NoResourceFoundException.class,
            org.springframework.web.servlet.NoHandlerFoundException.class})
    public ResponseEntity<ProblemDetail> handleNotFound(Exception ex) {
        return plain(org.springframework.http.HttpStatus.NOT_FOUND, "Not found", "The requested resource does not exist.");
    }

    @ExceptionHandler(org.springframework.web.HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ProblemDetail> handleMethod(Exception ex) {
        return plain(org.springframework.http.HttpStatus.METHOD_NOT_ALLOWED, "Method not allowed",
                "This endpoint does not support that HTTP method.");
    }

    private static ResponseEntity<ProblemDetail> plain(org.springframework.http.HttpStatus status, String title,
                                                       String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setTitle(title);
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(pd);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> handleUnexpected(Exception ex) {
        // Log the exception type only; messages may contain user content.
        log.error("Unexpected error: type={}", ex.getClass().getName());
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(
                org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR,
                "Something went wrong on our side. Please try again.");
        pd.setTitle("Unexpected error");
        pd.setProperty("code", "INTERNAL_ERROR");
        return ResponseEntity.status(500).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(pd);
    }

    private static ErrorCode missingPartCode(String name) {
        if ("consent".equals(name)) {
            return ErrorCode.CONSENT_REQUIRED;
        }
        if ("jobDescription".equals(name)) {
            return ErrorCode.JOB_DESCRIPTION_EMPTY;
        }
        return ErrorCode.CV_FILE_MISSING;
    }

    static ResponseEntity<ProblemDetail> respond(ErrorCode code, Integer retryAfterSeconds) {
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(code.status())
                .contentType(MediaType.APPLICATION_PROBLEM_JSON);
        if (retryAfterSeconds != null) {
            builder.header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
        }
        return builder.body(ProblemFactory.of(code, retryAfterSeconds));
    }
}
