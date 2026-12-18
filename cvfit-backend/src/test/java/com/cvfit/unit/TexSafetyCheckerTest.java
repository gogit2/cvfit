package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.power.tex.TexEscaper;
import com.cvfit.power.tex.TexSafetyChecker;
import org.junit.jupiter.api.Test;

class TexSafetyCheckerTest {

    private final TexSafetyChecker checker = new TexSafetyChecker();
    private final TexEscaper escaper = new TexEscaper();

    @Test
    void acceptsPlainAndAllowlistedText() {
        assertThat(checker.isSafe("Built \\textbf{Java} services for R\\&D", "Built Java services")).isTrue();
        assertThat(checker.isSafe("Built services \\hfill x", "Built services \\hfill y")).isTrue();
    }

    @Test
    void rejectsStructureBreakingText() {
        assertThat(checker.isSafe("Built {Java services", "Built Java services")).isFalse();
        assertThat(checker.isSafe("Built } Java {", "Built Java services")).isFalse();
        assertThat(checker.isSafe("\\begin{itemize} x", "x")).isFalse();
        assertThat(checker.isSafe("costs $5$", "costs")).isFalse();
        assertThat(checker.isSafe("text % comment", "text")).isFalse();
        assertThat(checker.isSafe("text \\input{evil}", "text")).isFalse();
        assertThat(checker.isSafe("", "text")).isFalse();
    }

    @Test
    void languageWrappersMustSurvive() {
        String original = "طورت خدمات باستخدام \\textenglish{Spring Boot}";
        assertThat(checker.isSafe("طورت خدمات خلفية باستخدام \\textenglish{Spring Boot}", original)).isTrue();
        assertThat(checker.isSafe("طورت خدمات باستخدام Spring Boot", original)).isFalse();
    }

    @Test
    void escaperEscapesBareSpecials() {
        assertThat(escaper.escape("R&D grew 50% in C# _x_ ^2 $10")).isEqualTo("R\\&D grew 50\\% in C\\# \\_x\\_ \\^{}2 \\$10");
        assertThat(escaper.escape("R\\&D 50\\% \\textbf{x}")).isEqualTo("R\\&D 50\\% \\textbf{x}");
        assertThat(escaper.escape("سارة & فريق")).isEqualTo("سارة \\& فريق");
        assertThat(checker.isSafe(escaper.escape("R&D grew 50%"), "R\\&D")).isTrue();
    }
}
