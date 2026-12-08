package com.cvfit.manual;

import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.ManualAnswer;
import com.cvfit.dto.ai.IntroText;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.service.IntroValidator;
import com.cvfit.service.MatchValidator;
import com.fasterxml.jackson.core.JsonParseException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import jakarta.validation.Validator;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Parses an answer pasted back from the user's own AI (contracts/manual-answer.md). The answer is
 * untrusted: lenient about surrounding text and extra fields, strict about required structure.
 * Errors carry a reason category, never the answer content.
 */
@Component
public class ManualAnswerParser {

    public static final int MAX_ANSWER_CHARS = 100_000;
    public static final int MAX_INTRO_ANSWER_CHARS = 20_000;

    public enum Reason { NOT_JSON, MISSING_FIELDS, UNKNOWN_REQUIREMENT, INCOMPLETE_ASSESSMENTS, INTRO_LINES }

    private static final Pattern FENCE = Pattern.compile("```[a-zA-Z]*\\s*(\\{.*?})\\s*```", Pattern.DOTALL);

    private final ObjectMapper lenient = JsonMapper.builder()
            .findAndAddModules()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .enable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .build();
    private final Validator validator;
    private final MatchValidator matchValidator;
    private final IntroValidator introValidator;

    public ManualAnswerParser(Validator validator, MatchValidator matchValidator, IntroValidator introValidator) {
        this.validator = validator;
        this.matchValidator = matchValidator;
        this.introValidator = introValidator;
    }

    public ManualAnswer parseAnalysis(String answer, IntroOptions options) {
        ManualAnswer parsed = parse(checkSize(answer, MAX_ANSWER_CHARS), ManualAnswer.class);
        MatchValidator.Violation v = matchValidator.check(parsed.assessments(), parsed.suggestions(),
                parsed.intro().text(), parsed.jobProfile(), options);
        if (v != null) {
            throw invalid(Reason.valueOf(v.reason().name()));
        }
        return parsed;
    }

    public IntroText parseIntro(String answer, IntroOptions options) {
        IntroText parsed = parse(checkSize(answer, MAX_INTRO_ANSWER_CHARS), IntroText.class);
        if (introValidator.violation(parsed.text(), options) != null) {
            throw invalid(Reason.INTRO_LINES);
        }
        return parsed;
    }

    private static String checkSize(String answer, int max) {
        if (answer == null || answer.isBlank()) {
            throw new CvfitException(ErrorCode.MANUAL_ANSWER_EMPTY);
        }
        if (answer.length() > max) {
            throw new CvfitException(ErrorCode.MANUAL_ANSWER_TOO_LONG);
        }
        return answer;
    }

    private <T> T parse(String answer, Class<T> type) {
        String json = locateJson(answer);
        T value;
        try {
            value = lenient.readValue(json, type);
        } catch (JsonParseException e) {
            throw invalid(Reason.NOT_JSON);
        } catch (JsonProcessingException e) {
            throw invalid(Reason.MISSING_FIELDS);
        }
        if (value == null || !validator.validate(value).isEmpty()) {
            throw invalid(Reason.MISSING_FIELDS);
        }
        return value;
    }

    /** One fenced JSON block, else the single balanced top-level {...} object; otherwise NOT_JSON. */
    public static String locateJson(String answer) {
        Matcher fence = FENCE.matcher(answer);
        List<String> fenced = new ArrayList<>();
        while (fence.find()) {
            fenced.add(fence.group(1));
        }
        if (fenced.size() == 1) {
            return fenced.get(0);
        }
        List<String> objects = topLevelObjects(answer);
        if (objects.size() != 1) {
            throw invalid(Reason.NOT_JSON);
        }
        return objects.get(0);
    }

    private static List<String> topLevelObjects(String s) {
        List<String> result = new ArrayList<>();
        int depth = 0;
        int start = -1;
        boolean inString = false;
        boolean escaped = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (c == '\\') {
                    escaped = true;
                } else if (c == '"') {
                    inString = false;
                }
                continue;
            }
            if (c == '"' && depth > 0) {
                inString = true;
            } else if (c == '{') {
                if (depth == 0) {
                    start = i;
                }
                depth++;
            } else if (c == '}' && depth > 0) {
                depth--;
                if (depth == 0) {
                    result.add(s.substring(start, i + 1));
                }
            }
        }
        return result;
    }

    public static CvfitException invalid(Reason reason) {
        return new CvfitException(ErrorCode.MANUAL_ANSWER_INVALID).withReason(reason.name());
    }
}
