package com.cvfit.client;

import java.util.regex.Pattern;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * The user's own AI provider key, sent with each request. It is used for that request only and is
 * never stored, logged or put in an error (Principle II).
 */
public final class UserApiKey {

    public static final String HEADER = "X-AI-Key";
    public static final String DOC = "The user's own API key for the chosen AI (options with requiresApiKey). Never stored or logged.";
    private static final Pattern SHAPE = Pattern.compile("[\\x21-\\x7E]{8,300}");

    private UserApiKey() {
    }

    /** The key of the current request; call on the request thread. */
    static String require() {
        String key = RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes request
                ? request.getRequest().getHeader(HEADER) : null;
        if (key == null || key.isBlank()) {
            throw new CvfitException(ErrorCode.API_KEY_REQUIRED);
        }
        key = key.strip();
        if (!SHAPE.matcher(key).matches()) {
            throw new CvfitException(ErrorCode.API_KEY_INVALID);
        }
        return key;
    }
}
