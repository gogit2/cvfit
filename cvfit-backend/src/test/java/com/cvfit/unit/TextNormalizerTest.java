package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.scoring.TextNormalizer;
import org.junit.jupiter.api.Test;

class TextNormalizerTest {

    @Test
    void lowercasesAndCollapsesWhitespace() {
        assertThat(TextNormalizer.normalize("  Led   a TEAM\n\tof 5 ")).isEqualTo("led a team of 5");
    }

    @Test
    void replacesPunctuationWithSpace() {
        assertThat(TextNormalizer.normalize("Java, Spring-Boot; (SQL)!")).isEqualTo("java spring boot sql");
    }

    @Test
    void appliesNfkc() {
        // Full-width letters and ligature normalize to ASCII
        assertThat(TextNormalizer.normalize("ＪＡＶＡ ﬁle")).isEqualTo("java file");
    }

    @Test
    void removesArabicDiacriticsAndTatweel() {
        String withMarks = "مُهَنْدِس بـــرمجيات";
        assertThat(TextNormalizer.normalize(withMarks)).isEqualTo("مهندس برمجيات");
    }

    @Test
    void nullBecomesEmpty() {
        assertThat(TextNormalizer.normalize(null)).isEmpty();
    }
}
