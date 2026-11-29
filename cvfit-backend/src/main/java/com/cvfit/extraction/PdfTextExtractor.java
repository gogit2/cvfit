package com.cvfit.extraction;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import java.io.IOException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

/** Extracts text from an in-memory PDF. Password-protected or corrupt files are unreadable. */
@Component
public class PdfTextExtractor {

    public String extract(byte[] bytes) {
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            return stripper.getText(doc);
        } catch (IOException | RuntimeException e) {
            // Includes InvalidPasswordException for encrypted PDFs.
            throw new CvfitException(ErrorCode.UNREADABLE_FILE, null, null);
        }
    }
}
