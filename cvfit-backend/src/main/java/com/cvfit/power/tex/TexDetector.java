package com.cvfit.power.tex;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Verifies by content that an upload is LaTeX source in UTF-8 (FR-002) and decodes it. */
@Component
public class TexDetector {

    private static final Pattern LATEX_MARKER =
            Pattern.compile("\\\\(documentclass|begin\\s*\\{|section|item\\b|cventry|cvsection|cvitem)");

    /** @return the decoded text, BOM kept so the round trip stays exact */
    public String decode(byte[] bytes) {
        if (bytes == null || bytes.length == 0 || startsWith(bytes, "%PDF-") || startsWith(bytes, "PK")) {
            throw new CvfitException(ErrorCode.NOT_LATEX);
        }
        for (byte b : bytes) {
            if (b == 0) {
                throw new CvfitException(ErrorCode.NOT_LATEX);
            }
        }
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            throw new CvfitException(ErrorCode.NOT_LATEX);
        }
        return checkText(text);
    }

    /** Same check for text that arrives already decoded (manual flow). */
    public String checkText(String text) {
        if (text == null || !LATEX_MARKER.matcher(text).find() || text.indexOf('\0') >= 0) {
            throw new CvfitException(ErrorCode.NOT_LATEX);
        }
        return text;
    }

    private static boolean startsWith(byte[] bytes, String prefix) {
        byte[] p = prefix.getBytes(StandardCharsets.US_ASCII);
        if (bytes.length < p.length) {
            return false;
        }
        for (int i = 0; i < p.length; i++) {
            if (bytes[i] != p[i]) {
                return false;
            }
        }
        return true;
    }
}
