package com.cvfit.client;

import com.cvfit.config.CvfitProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Calls the AI and turns its output into a validated object (Principle IV, research R4):
 * strict JSON parsing, Bean Validation, optional extra checks, and up to {@code maxRetries}
 * retries with a correction note; then {@code AI_INVALID_OUTPUT}. Raw AI output is never
 * logged or put in exceptions.
 */
@Component
public class StructuredAiCaller {

    private static final Logger log = LoggerFactory.getLogger(StructuredAiCaller.class);

    private final Validator validator;
    private final int maxRetries;
    private final ObjectMapper strictMapper = JsonMapper.builder()
            .findAndAddModules()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    public StructuredAiCaller(Validator validator, CvfitProperties properties) {
        this.validator = validator;
        this.maxRetries = properties.ai().maxRetries();
    }

    /**
     * @param extraValidation returns {@code null} when valid, otherwise a short violation category
     *                        (no user content) that is fed back to the model on retry
     */
    public <T> T call(AiClient aiClient, AiPrompt prompt, Class<T> type, Function<T, String> extraValidation) {
        AiPrompt current = prompt;
        for (int attempt = 0; attempt <= maxRetries; attempt++) {
            String raw = aiClient.complete(current);
            String violation;
            try {
                T value = strictMapper.readValue(stripFences(raw), type);
                violation = validate(value, extraValidation);
                if (violation == null) {
                    return value;
                }
            } catch (JsonProcessingException e) {
                violation = "output was not valid JSON for the schema (" + e.getClass().getSimpleName() + ")";
            }
            log.warn("AI output invalid: promptId={} attempt={} violation={}", prompt.promptId(), attempt + 1,
                    violation);
            current = prompt.withUser(prompt.user() + "\n\nYour previous output was invalid (" + violation
                    + "). Return only valid JSON matching the schema.");
        }
        throw new CvfitException(ErrorCode.AI_INVALID_OUTPUT);
    }

    public <T> String validate(T value, Function<T, String> extraValidation) {
        if (value == null) {
            return "empty output";
        }
        Set<ConstraintViolation<T>> violations = validator.validate(value);
        if (!violations.isEmpty()) {
            ConstraintViolation<T> v = violations.iterator().next();
            return "field '" + v.getPropertyPath() + "' " + v.getMessage();
        }
        return extraValidation == null ? null : extraValidation.apply(value);
    }

    static String stripFences(String raw) {
        if (raw == null) {
            return "";
        }
        String s = raw.strip();
        if (s.startsWith("```")) {
            int firstNewline = s.indexOf('\n');
            s = firstNewline < 0 ? "" : s.substring(firstNewline + 1);
            if (s.endsWith("```")) {
                s = s.substring(0, s.length() - 3);
            }
        }
        return s.strip();
    }
}
