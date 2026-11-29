package com.cvfit.extraction;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import org.springframework.stereotype.Component;

/**
 * Detects type and extracts CV text entirely in memory (Principle II). Rejects image-only or empty
 * CVs and caps text length (research R2).
 */
@Component
public class CvTextExtractor {

    public static final int MIN_NON_WHITESPACE_CHARS = 200;
    public static final int MAX_TEXT_CHARS = 50_000;

    private final FileTypeDetector detector;
    private final PdfTextExtractor pdf;
    private final DocxTextExtractor docx;

    public CvTextExtractor(FileTypeDetector detector, PdfTextExtractor pdf, DocxTextExtractor docx) {
        this.detector = detector;
        this.pdf = pdf;
        this.docx = docx;
    }

    public String extract(byte[] bytes) {
        String text = switch (detector.detect(bytes)) {
            case PDF -> pdf.extract(bytes);
            case DOCX -> docx.extract(bytes);
        };
        if (text == null || countNonWhitespace(text) < MIN_NON_WHITESPACE_CHARS) {
            throw new CvfitException(ErrorCode.EMPTY_CV_TEXT);
        }
        return text.length() > MAX_TEXT_CHARS ? text.substring(0, MAX_TEXT_CHARS) : text;
    }

    private static int countNonWhitespace(String s) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) {
            if (!Character.isWhitespace(s.charAt(i))) {
                n++;
            }
        }
        return n;
    }
}
