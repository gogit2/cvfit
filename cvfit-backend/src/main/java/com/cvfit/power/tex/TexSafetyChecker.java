package com.cvfit.power.tex;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Checks that new segment text cannot break the document (Principle VIII, research R4): balanced
 * braces, no environments, no math or comments, only allowlisted commands or commands already in the
 * original segment, and every structural command of the original (e.g. RTL commands) still present.
 */
@Component
public class TexSafetyChecker {

    private static final Set<Character> TEXT_ESCAPES = Set.of('&', '%', '$', '#', '_', '{', '}', ' ', ',', ';',
            ':', '!', '\'', '`', '"', '^', '~', '=', '.', '-', '/', '@');

    public boolean isSafe(String newText, String originalSegment) {
        if (newText == null || newText.isBlank()) {
            return false;
        }
        Map<String, Integer> newCommands = commands(newText);
        if (newCommands == null) {
            return false;
        }
        Map<String, Integer> originalCommands = commands(originalSegment);
        if (originalCommands == null) {
            originalCommands = Map.of();
        }
        if (newCommands.containsKey("begin") || newCommands.containsKey("end")) {
            return false;
        }
        for (String name : newCommands.keySet()) {
            boolean allowed = TexSegmenter.INLINE_WITH_ARG.contains(name) || TexSegmenter.INLINE_NO_ARG.contains(name)
                    || (name.length() == 1 && TEXT_ESCAPES.contains(name.charAt(0)))
                    || originalCommands.containsKey(name);
            if (!allowed) {
                return false;
            }
        }
        for (String name : originalCommands.keySet()) {
            boolean structural = TexSegmenter.LANGUAGE_WRAPPERS.contains(name)
                    || (!TexSegmenter.INLINE_WITH_ARG.contains(name)
                    && !TexSegmenter.INLINE_NO_ARG.contains(name) && name.length() > 1);
            if (structural && !newCommands.containsKey(name)) {
                return false;
            }
        }
        return true;
    }

    /** Command names with counts, or null when braces are unbalanced or bare {@code $ %} appear. */
    static Map<String, Integer> commands(String text) {
        Map<String, Integer> out = new HashMap<>();
        int depth = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\\') {
                if (i + 1 >= text.length()) {
                    return null;
                }
                char n = text.charAt(i + 1);
                String name;
                if (Character.isLetter(n)) {
                    int j = i + 1;
                    while (j < text.length() && Character.isLetter(text.charAt(j))) {
                        j++;
                    }
                    name = text.substring(i + 1, j);
                    i = j - 1;
                } else {
                    name = String.valueOf(n);
                    i++;
                }
                out.merge(name, 1, Integer::sum);
            } else if (c == '{') {
                depth++;
            } else if (c == '}') {
                if (--depth < 0) {
                    return null;
                }
            } else if (c == '$' || c == '%' || c == '&' || c == '#') {
                return null;
            }
        }
        return depth == 0 ? out : null;
    }
}
