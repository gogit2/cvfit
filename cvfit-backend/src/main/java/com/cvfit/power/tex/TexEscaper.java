package com.cvfit.power.tex;

import org.springframework.stereotype.Component;

/**
 * Escapes LaTeX special characters that the AI wrote as plain text ({@code & % $ # _ ^}); existing
 * escapes and commands are kept; Unicode (including Arabic) is untouched (research R4).
 */
@Component
public class TexEscaper {

    public String escape(String text) {
        if (text == null) {
            return null;
        }
        StringBuilder sb = new StringBuilder(text.length() + 8);
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '\\' && i + 1 < text.length()) {
                sb.append(c).append(text.charAt(i + 1));
                i++;
                continue;
            }
            switch (c) {
                case '&', '%', '$', '#', '_' -> sb.append('\\').append(c);
                case '^' -> sb.append("\\^{}");
                default -> sb.append(c);
            }
        }
        return sb.toString();
    }
}
