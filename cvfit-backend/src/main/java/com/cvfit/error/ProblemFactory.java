package com.cvfit.error;

import java.net.URI;
import org.springframework.http.ProblemDetail;

/** Builds RFC 7807 problem details for an {@link ErrorCode}. */
public final class ProblemFactory {

    private ProblemFactory() {
    }

    public static ProblemDetail of(ErrorCode code, Integer retryAfterSeconds) {
        return of(code, retryAfterSeconds, null, null);
    }

    public static ProblemDetail of(ErrorCode code, Integer retryAfterSeconds, String option, String reason) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(code.status(), code.defaultMessage());
        pd.setType(URI.create("https://cvfit.app/errors/" + code.name().toLowerCase().replace('_', '-')));
        pd.setTitle(code.title());
        pd.setProperty("code", code.name());
        if (retryAfterSeconds != null) {
            pd.setProperty("retryAfterSeconds", retryAfterSeconds);
        }
        if (option != null) {
            pd.setProperty("option", option);
        }
        if (reason != null) {
            pd.setProperty("reason", reason);
        }
        return pd;
    }
}
