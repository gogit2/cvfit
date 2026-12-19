package com.cvfit.power.guard;

import com.cvfit.power.tex.Segment;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.power.tex.TexSegmenter;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.scoring.TextNormalizer;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The CV text the AI is allowed to see and that changes are checked against: every non-header
 * segment, contact details redacted. Holds both the LaTeX source and plain-text forms so evidence
 * quoted either way can be verified.
 */
public final class CvCorpus {

    private static final Pattern DIGITS = Pattern.compile("\\d+");

    private final Map<String, String> redactedSegments = new LinkedHashMap<>();
    private final String normalized;
    private final String lower;
    private final Set<String> numbers = new HashSet<>();

    public CvCorpus(TexDocument doc, ContactRedactor redactor) {
        StringBuilder all = new StringBuilder();
        for (Segment s : doc.segments().values()) {
            if (s.isHeader()) {
                continue;
            }
            String redacted = redactor.redact(s.original());
            redactedSegments.put(s.id(), redacted);
            all.append(redacted).append('\n').append(TexSegmenter.plainText(redacted)).append('\n');
        }
        String text = all.toString();
        this.normalized = TextNormalizer.normalize(text);
        this.lower = ContactRedactor.normalizeDigitsPublic(text).toLowerCase(Locale.ROOT);
        Matcher m = DIGITS.matcher(this.lower);
        while (m.find()) {
            numbers.add(stripZeros(m.group()));
        }
    }

    /** Redacted text of each segment that may be sent to an AI (header segments excluded). */
    public Map<String, String> redactedSegments() {
        return redactedSegments;
    }

    public String normalizedText() {
        return normalized;
    }

    public boolean containsNumber(String digits) {
        return numbers.contains(stripZeros(digits));
    }

    /** Whole-word, case-insensitive presence of a term in the CV text. */
    public boolean containsTerm(String term) {
        return containsWord(lower, term);
    }

    static boolean containsWord(String haystackLower, String term) {
        String t = term.toLowerCase(Locale.ROOT);
        return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(t) + "(?![\\p{L}\\p{N}])")
                .matcher(haystackLower).find();
    }

    private static String stripZeros(String digits) {
        String s = digits.replaceFirst("^0+(?=\\d)", "");
        return s;
    }
}
