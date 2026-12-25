package com.cvfit.support;

import com.cvfit.client.UserApiKey;
import org.junit.jupiter.api.extension.AfterEachCallback;
import org.junit.jupiter.api.extension.BeforeEachCallback;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Gives tests that call services directly a current request carrying the user's API key. */
public class UserKey implements BeforeEachCallback, AfterEachCallback {

    public static final String VALUE = "test-user-KEY-CANARY-77";
    private final String key;

    public UserKey() {
        this(VALUE);
    }

    public UserKey(String key) {
        this.key = key;
    }

    @Override
    public void beforeEach(ExtensionContext context) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        if (key != null) {
            request.addHeader(UserApiKey.HEADER, key);
        }
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    @Override
    public void afterEach(ExtensionContext context) {
        RequestContextHolder.resetRequestAttributes();
    }
}
