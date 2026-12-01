package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.dto.Keyword;
import com.cvfit.scoring.KeywordMatcher;
import com.cvfit.scoring.TextNormalizer;
import java.util.List;
import org.junit.jupiter.api.Test;

class KeywordMatcherTest {

    private final KeywordMatcher matcher = new KeywordMatcher();

    private static Keyword k(String term, String... variants) {
        return new Keyword(term, List.of(variants));
    }

    @Test
    void wholeWordCaseInsensitive() {
        String cv = TextNormalizer.normalize("Built UIs with JavaScript and spring boot; used SQL.");
        KeywordMatcher.Result r = matcher.match(List.of(k("Java"), k("Spring Boot"), k("sql")), cv);
        assertThat(r.found()).containsExactly("Spring Boot", "sql");
        assertThat(r.missing()).containsExactly("Java");
    }

    @Test
    void variantsMatchAcrossLanguages() {
        String englishCv = TextNormalizer.normalize("Skills: Java, Spring Boot");
        KeywordMatcher.Result r = matcher.match(
                List.of(k("جافا", "Java"), k("سبرينغ بوت", "Spring Boot"), k("كوبرنيتس", "Kubernetes")), englishCv);
        assertThat(r.found()).containsExactly("جافا", "سبرينغ بوت");
        assertThat(r.missing()).containsExactly("كوبرنيتس");
    }

    @Test
    void arabicKeywordInArabicCv() {
        String cv = TextNormalizer.normalize("خبرة في تطوير الواجهات الخلفية باستخدام جافا");
        assertThat(matcher.match(List.of(k("جافا")), cv).found()).containsExactly("جافا");
    }

    @Test
    void preservesOrderAndCounts() {
        KeywordMatcher.Result r = matcher.match(List.of(k("Go"), k("Rust")), "java developer");
        assertThat(r.missing()).containsExactly("Go", "Rust");
        assertThat(r.total()).isEqualTo(2);
    }
}
