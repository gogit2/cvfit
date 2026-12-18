package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.power.tex.TexDetector;
import com.cvfit.support.FixtureFactory;
import com.cvfit.support.TexFixtures;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.FieldSource;

class TexDetectorTest {

    private final TexDetector detector = new TexDetector();

    static final java.util.List<String> VALID = TexFixtures.VALID;

    @ParameterizedTest
    @FieldSource("VALID")
    void decodesEveryFixture(String name) {
        assertThat(detector.decode(TexFixtures.bytes(name))).isEqualTo(TexFixtures.text(name));
    }

    @Test
    void keepsBom() {
        assertThat(detector.decode(TexFixtures.bytes("article-crlf.tex"))).startsWith("\uFEFF");
    }

    @Test
    void rejectsPdfDocxBinaryAndPlainText() {
        assertNotLatex(FixtureFactory.cvValidPdf());
        assertNotLatex(FixtureFactory.cvValidDocx());
        assertNotLatex(FixtureFactory.legacyDoc());
        assertNotLatex("Just my CV in plain text, no LaTeX here at all.".getBytes(StandardCharsets.UTF_8));
        assertNotLatex(new byte[0]);
    }

    @Test
    void rejectsLatin1() {
        assertNotLatex("\\section{Exp\u00e9rience}".getBytes(StandardCharsets.ISO_8859_1));
    }

    private void assertNotLatex(byte[] bytes) {
        assertThatThrownBy(() -> detector.decode(bytes))
                .isInstanceOfSatisfying(CvfitException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.NOT_LATEX));
    }
}
