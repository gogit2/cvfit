package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.extraction.CvTextExtractor;
import com.cvfit.extraction.DocxTextExtractor;
import com.cvfit.extraction.FileTypeDetector;
import com.cvfit.extraction.PdfTextExtractor;
import com.cvfit.support.FixtureFactory;
import java.util.List;
import org.junit.jupiter.api.Test;

class CvTextExtractorTest {

    private final CvTextExtractor extractor =
            new CvTextExtractor(new FileTypeDetector(), new PdfTextExtractor(), new DocxTextExtractor());

    @Test
    void extractsPdfText() {
        String text = extractor.extract(FixtureFactory.cvValidPdf());
        assertThat(text).contains("Built REST APIs with Spring Boot", "Cairo University");
    }

    @Test
    void extractsDocxText() {
        String text = extractor.extract(FixtureFactory.cvValidDocx());
        assertThat(text).contains("Designed PostgreSQL schemas", FixtureFactory.CV_CANARY);
    }

    @Test
    void scannedPdfHasNoText() {
        assertCode(FixtureFactory.cvScannedPdf(), ErrorCode.EMPTY_CV_TEXT);
    }

    @Test
    void encryptedPdfIsUnreadable() {
        assertCode(FixtureFactory.cvEncryptedPdf(), ErrorCode.UNREADABLE_FILE);
    }

    @Test
    void corruptPdfIsUnreadable() {
        assertCode(FixtureFactory.corruptPdf(), ErrorCode.UNREADABLE_FILE);
    }

    @Test
    void shortTextIsTreatedAsEmpty() {
        assertCode(FixtureFactory.pdf(List.of("Jane Doe", "Engineer")), ErrorCode.EMPTY_CV_TEXT);
    }

    @Test
    void longTextIsTruncated() {
        String line = "Experienced engineer building reliable systems with Java and SQL every day. ";
        byte[] big = docxOf(line.repeat(800)); // > 50,000 characters
        assertThat(extractor.extract(big)).hasSize(CvTextExtractor.MAX_TEXT_CHARS);
    }

    private static byte[] docxOf(String paragraph) {
        try (var doc = new org.apache.poi.xwpf.usermodel.XWPFDocument();
             var out = new java.io.ByteArrayOutputStream()) {
            doc.createParagraph().createRun().setText(paragraph);
            doc.write(out);
            return out.toByteArray();
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    private void assertCode(byte[] bytes, ErrorCode code) {
        assertThatThrownBy(() -> extractor.extract(bytes))
                .isInstanceOf(CvfitException.class)
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(code);
    }
}
