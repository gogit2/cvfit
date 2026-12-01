package com.cvfit.scoring;

import com.cvfit.dto.Keyword;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;

/**
 * Deterministic keyword check (FR-012, FR-017b): a keyword is found when its term or any variant
 * appears as a whole word/phrase in the normalized CV text.
 */
@Component
public class KeywordMatcher {

    public record Result(List<String> found, List<String> missing) {
        public int total() {
            return found.size() + missing.size();
        }
    }

    public Result match(List<Keyword> keywords, String normalizedCvText) {
        String haystack = " " + normalizedCvText + " ";
        List<String> found = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        for (Keyword k : keywords) {
            boolean present = Stream.concat(Stream.of(k.term()), k.variants().stream())
                    .map(TextNormalizer::normalize)
                    .filter(s -> !s.isEmpty())
                    .anyMatch(s -> haystack.contains(" " + s + " "));
            (present ? found : missing).add(k.term());
        }
        return new Result(List.copyOf(found), List.copyOf(missing));
    }
}
