package com.cvfit.privacy;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Removes contact details from CV text before it is sent to any AI or put into a manual prompt
 * (FR-009a, research R7): emails, phone numbers and web/profile links. Evidence is verified against
 * the same redacted text, so quotes can never contain removed details.
 */
@Component
public class ContactRedactor {

    public static final String EMAIL = "[email removed]";
    public static final String PHONE = "[phone removed]";
    public static final String LINK = "[link removed]";

    private static final Pattern EMAIL_RE =
            Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern URL_RE = Pattern.compile(
            "(?i)(?:https?://|www\\.)\\S+"
                    + "|\\b(?:linkedin\\.com|github\\.com|gitlab\\.com|twitter\\.com|x\\.com|behance\\.net"
                    + "|dribbble\\.com|stackoverflow\\.com|medium\\.com)/\\S*");
    /** Digit runs with phone-style separators (space, dot, dash, parentheses), optional leading +. */
    private static final Pattern PHONE_CANDIDATE_RE =
            Pattern.compile("(?<![\\w+])\\+?\\(?\\d[\\d .()\\-]{6,}\\d(?!\\w)");
    private static final Pattern YEAR_RANGE_RE =
            Pattern.compile("(?:19|20)\\d{2}\\s*[-.]\\s*(?:19|20)\\d{2}");

    public String redact(String text) {
        if (text == null || text.isEmpty()) {
            return text;
        }
        String s = normalizeDigits(text);
        s = EMAIL_RE.matcher(s).replaceAll(Matcher.quoteReplacement(EMAIL));
        s = URL_RE.matcher(s).replaceAll(Matcher.quoteReplacement(LINK));
        Matcher m = PHONE_CANDIDATE_RE.matcher(s);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String candidate = m.group();
            m.appendReplacement(sb, Matcher.quoteReplacement(isPhone(candidate) ? PHONE : candidate));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /** True when the text contains an email, a web/profile link or a phone number. */
    public boolean containsContact(String text) {
        if (text == null || text.isEmpty()) {
            return false;
        }
        String s = normalizeDigits(text);
        if (EMAIL_RE.matcher(s).find() || URL_RE.matcher(s).find()) {
            return true;
        }
        Matcher m = PHONE_CANDIDATE_RE.matcher(s);
        while (m.find()) {
            if (isPhone(m.group())) {
                return true;
            }
        }
        return false;
    }

    static boolean isPhone(String candidate) {
        String trimmed = candidate.strip();
        if (YEAR_RANGE_RE.matcher(trimmed).matches()) {
            return false;
        }
        // Date ranges such as "2018.05 - 2020.06" contain two 4-digit years: not a phone number.
        long years = java.util.Arrays.stream(trimmed.split("[^0-9]+"))
                .filter(g -> g.matches("(?:19|20)\\d{2}")).count();
        if (years >= 2) {
            return false;
        }
        long digits = trimmed.chars().filter(Character::isDigit).count();
        return digits >= 8 && digits <= 15;
    }

    /** Public form of {@link #normalizeDigits(String)} for other packages. */
    public static String normalizeDigitsPublic(String s) {
        return normalizeDigits(s);
    }

    /** Arabic-Indic and Extended Arabic-Indic digits to ASCII so phone numbers are detected. */
    static String normalizeDigits(String s) {
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= '٠' && c <= '٩') {
                sb.append((char) ('0' + (c - '٠')));
            } else if (c >= '۰' && c <= '۹') {
                sb.append((char) ('0' + (c - '۰')));
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }
}
