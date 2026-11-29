package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.extraction.DetectedType;
import com.cvfit.extraction.FileTypeDetector;
import com.cvfit.support.FixtureFactory;
import org.junit.jupiter.api.Test;

class FileTypeDetectorTest {

    private final FileTypeDetector detector = new FileTypeDetector();

    @Test
    void detectsPdfByMagicBytes() {
        assertThat(detector.detect(FixtureFactory.cvValidPdf())).isEqualTo(DetectedType.PDF);
    }

    @Test
    void detectsDocxByZipEntry() {
        assertThat(detector.detect(FixtureFactory.cvValidDocx())).isEqualTo(DetectedType.DOCX);
    }

    @Test
    void rejectsZipWithoutWordDocument() {
        assertUnsupported(FixtureFactory.plainZip());
    }

    @Test
    void rejectsTextRenamedAsPdf() {
        assertUnsupported(FixtureFactory.textRenamedAsPdf());
    }

    @Test
    void rejectsLegacyDoc() {
        assertUnsupported(FixtureFactory.legacyDoc());
    }

    @Test
    void rejectsEmptyBytes() {
        assertUnsupported(new byte[0]);
    }

    private void assertUnsupported(byte[] bytes) {
        assertThatThrownBy(() -> detector.detect(bytes))
                .isInstanceOf(CvfitException.class)
                .extracting(e -> ((CvfitException) e).code()).isEqualTo(ErrorCode.UNSUPPORTED_FORMAT);
    }
}
