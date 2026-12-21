package com.cvfit.power;

import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.power.ai.PowerManualAnswer;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.manual.ManualAnswerParser;
import com.cvfit.manual.ManualAnswerParser.Reason;
import com.fasterxml.jackson.core.JsonParseException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import jakarta.validation.Validator;
import java.util.HashSet;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Parses a Power my CV answer pasted back from the user's own AI (contracts/power-answer.md).
 * Lenient about surrounding text (code fences, chatter) and extra fields; strict about the required
 * structure. Facts in the edits are checked later by {@code ChangeVerifier}. Errors never carry content.
 */
@Component
public class PowerAnswerParser {

    public static final int MAX_ANSWER_CHARS = ManualAnswerParser.MAX_ANSWER_CHARS;

    private final ObjectMapper lenient = JsonMapper.builder()
            .findAndAddModules()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .build();
    private final Validator validator;

    public PowerAnswerParser(Validator validator) {
        this.validator = validator;
    }

    public PowerManualAnswer parse(String answer) {
        if (answer == null || answer.isBlank()) {
            throw new CvfitException(ErrorCode.MANUAL_ANSWER_EMPTY);
        }
        if (answer.length() > MAX_ANSWER_CHARS) {
            throw new CvfitException(ErrorCode.MANUAL_ANSWER_TOO_LONG);
        }
        String json = ManualAnswerParser.locateJson(answer);
        PowerManualAnswer parsed;
        try {
            parsed = lenient.readValue(json, PowerManualAnswer.class);
        } catch (JsonParseException e) {
            throw ManualAnswerParser.invalid(Reason.NOT_JSON);
        } catch (JsonProcessingException e) {
            throw ManualAnswerParser.invalid(Reason.MISSING_FIELDS);
        }
        if (parsed == null || !validator.validate(parsed).isEmpty()) {
            throw ManualAnswerParser.invalid(Reason.MISSING_FIELDS);
        }
        Set<String> ids = new HashSet<>();
        for (JobRequirement r : parsed.requirements()) {
            if (!ids.add(r.id())) {
                throw ManualAnswerParser.invalid(Reason.MISSING_FIELDS);
            }
        }
        return parsed;
    }
}
