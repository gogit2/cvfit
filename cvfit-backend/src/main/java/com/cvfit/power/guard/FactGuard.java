package com.cvfit.power.guard;

import com.cvfit.power.tex.Segment;
import com.cvfit.power.tex.TexSegmenter;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.scoring.TextNormalizer;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Deterministic no-fabrication checks for one proposed segment edit (Principle I, research R3).
 * Returns a violation category only, never content.
 */
@Component
public class FactGuard {

    public enum Violation { LOCKED, LENGTH, NEW_NUMBER, NEW_TERM, SKILL_REMOVED }

    private static final Pattern DIGITS = Pattern.compile("\\d+");
    private static final Pattern TOKEN_SPLIT = Pattern.compile("[\\s\\-–—]+");
    private static final String EDGE_PUNCTUATION = "()[]{}\"'“”‘’«»,;:!?…*•|";

    /**
     * @param newText escaped LaTeX text proposed for the segment
     */
    public Optional<Violation> check(Segment segment, String newText, CvCorpus corpus) {
        if (segment.locked()) {
            return Optional.of(Violation.LOCKED);
        }
        String newPlain = TexSegmenter.plainText(newText);
        if (newPlain.isBlank() || newText.length() > segment.original().length() * 1.5 + 40) {
            return Optional.of(Violation.LENGTH);
        }
        Matcher digits = DIGITS.matcher(ContactRedactor.normalizeDigitsPublic(newPlain));
        while (digits.find()) {
            if (!corpus.containsNumber(digits.group())) {
                return Optional.of(Violation.NEW_NUMBER);
            }
        }
        String originalLower = TexSegmenter.plainText(segment.original()).toLowerCase(Locale.ROOT);
        String[] tokens = TOKEN_SPLIT.split(newPlain);
        boolean sentenceStart = true;
        for (String raw : tokens) {
            String token = trimEdges(raw);
            boolean termLike = !token.isEmpty() && isTermLike(token, sentenceStart);
            if (termLike && !CvCorpus.containsWord(originalLower, token) && !corpus.containsTerm(token)) {
                return Optional.of(Violation.NEW_TERM);
            }
            sentenceStart = raw.endsWith(".") || raw.endsWith("!") || raw.endsWith("?") || raw.endsWith(":")
                    || raw.endsWith(";") || raw.equals("•");
        }
        if (segment.kind() == Segment.Kind.SKILLS) {
            String normalizedNew = " " + TextNormalizer.normalize(newPlain) + " ";
            for (String item : TexSegmenter.skillItems(segment.original())) {
                String n = TextNormalizer.normalize(item);
                if (!n.isEmpty() && !normalizedNew.contains(" " + n + " ")) {
                    return Optional.of(Violation.SKILL_REMOVED);
                }
            }
        }
        return Optional.empty();
    }

    /** Tool/name-like tokens: inner capitals, digits-free symbols (+ # / .), or capitalised mid-sentence. */
    static boolean isTermLike(String token, boolean sentenceStart) {
        if (token.codePointCount(0, token.length()) < 2 || token.chars().anyMatch(Character::isDigit)) {
            return false;
        }
        for (int i = 1; i < token.length(); i++) {
            if (Character.isUpperCase(token.charAt(i))) {
                return true;
            }
        }
        if (token.matches(".*[+#/].*") || token.matches(".+\\..+")) {
            return true;
        }
        return Character.isUpperCase(token.charAt(0)) && !sentenceStart;
    }

    private static String trimEdges(String raw) {
        int a = 0;
        int b = raw.length();
        while (a < b && EDGE_PUNCTUATION.indexOf(raw.charAt(a)) >= 0) {
            a++;
        }
        while (b > a && (EDGE_PUNCTUATION.indexOf(raw.charAt(b - 1)) >= 0 || raw.charAt(b - 1) == '.')) {
            b--;
        }
        return raw.substring(a, b);
    }
}
