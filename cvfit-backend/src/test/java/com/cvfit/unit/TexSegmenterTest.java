package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.power.tex.Piece;
import com.cvfit.power.tex.Segment;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.power.tex.TexSegmenter;
import com.cvfit.support.TexFixtures;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.FieldSource;

class TexSegmenterTest {

    private final TexSegmenter segmenter = TexFixtures.segmenter();

    static final List<String> VALID = TexFixtures.VALID;

    @ParameterizedTest
    @FieldSource("VALID")
    void roundTripIsExact(String name) {
        String source = TexFixtures.text(name);
        TexDocument doc = segmenter.segment(source);
        assertThat(doc.assemble(Map.of(), Map.of())).isEqualTo(source);
    }

    @ParameterizedTest
    @FieldSource("VALID")
    void idsAreDeterministic(String name) {
        String source = TexFixtures.text(name);
        assertThat(segmenter.segment(source).segments().keySet())
                .containsExactlyElementsOf(segmenter.segment(source).segments().keySet());
    }

    @Test
    void commentsAndPreambleAreNeverSegments() {
        TexDocument doc = segmenter.segment(TexFixtures.text("article-sample.tex"));
        assertThat(doc.segments().values()).noneMatch(s -> s.original().contains("secret note"));
        assertThat(doc.segments().values()).noneMatch(s -> s.original().contains("hyperref"));
        assertThat(doc.segments().values()).noneMatch(s -> s.original().contains("https://"));
    }

    @Test
    void headerAndContactAreLocked() {
        TexDocument doc = segmenter.segment(TexFixtures.text("article-sample.tex"));
        Segment name = find(doc, "Jane Doe").orElseThrow();
        assertThat(name.locked()).isTrue();
        assertThat(name.lockReason()).isEqualTo(Segment.LockReason.HEADER);
        assertThat(doc.segments().values()).filteredOn(s -> s.original().contains("example.com"))
                .allMatch(Segment::locked);
    }

    @Test
    void bulletsAreEditableAndGrouped() {
        TexDocument doc = segmenter.segment(TexFixtures.text("article-sample.tex"));
        Segment bullet = find(doc, "Developed payment services").orElseThrow();
        assertThat(bullet.locked()).isFalse();
        assertThat(bullet.kind()).isEqualTo(Segment.Kind.BULLET);
        assertThat(bullet.section()).isEqualTo("Experience");
        assertThat(bullet.original()).contains("50\\%");
        assertThat(doc.groups()).hasSize(2);
        assertThat(doc.groups().get("G1").items()).hasSize(3);
        assertThat(doc.groups().get("G2").items()).hasSize(2);
    }

    @Test
    void skillsLineIsSkillsKind() {
        TexDocument doc = segmenter.segment(TexFixtures.text("article-sample.tex"));
        Segment skills = find(doc, "Java, Spring Boot, SQL").orElseThrow();
        assertThat(skills.kind()).isEqualTo(Segment.Kind.SKILLS);
        assertThat(skills.locked()).isFalse();
        Segment education = find(doc, "BSc Computer Science, Cairo University, 2018").orElseThrow();
        assertThat(education.locked()).isTrue();
        assertThat(education.kind()).isNotEqualTo(Segment.Kind.SKILLS);
    }

    @Test
    void moderncvShortArgumentsLockedLongDescriptionEditable() {
        TexDocument doc = segmenter.segment(TexFixtures.text("moderncv-sample.tex"));
        assertThat(find(doc, "Senior Backend Developer").orElseThrow().locked()).isTrue();
        assertThat(find(doc, "Acme Corp").orElseThrow().locked()).isTrue();
        assertThat(find(doc, "BSc Computer Science").orElseThrow().locked()).isTrue();
        Segment desc = find(doc, "Designed PostgreSQL schemas").orElseThrow();
        assertThat(desc.locked()).isFalse();
        assertThat(desc.kind()).isEqualTo(Segment.Kind.ARGUMENT);
        assertThat(find(doc, "Java, Python, SQL").orElseThrow().kind()).isEqualTo(Segment.Kind.SKILLS);
        // Contact details live in the preamble: never part of any segment.
        assertThat(doc.segments().values()).noneMatch(s -> s.original().contains("123 4567"));
    }

    @Test
    void awesomeCvItemsAreBullets() {
        TexDocument doc = segmenter.segment(TexFixtures.text("awesomecv-sample.tex"));
        Segment item = find(doc, "Built batch data pipelines").orElseThrow();
        assertThat(item.kind()).isEqualTo(Segment.Kind.BULLET);
        assertThat(item.locked()).isFalse();
        assertThat(doc.groups().values()).anyMatch(g -> g.items().size() == 3);
    }

    @Test
    void arabicKeepsLanguageWrappersInsideSegments() {
        TexDocument doc = segmenter.segment(TexFixtures.text("arabic-sample.tex"));
        Segment bullet = find(doc, "طورت خدمات").orElseThrow();
        assertThat(bullet.original()).contains("\\textenglish{Spring Boot}");
        assertThat(bullet.locked()).isFalse();
        assertThat(find(doc, "\\textenglish{Java}،").orElseThrow().kind()).isEqualTo(Segment.Kind.SKILLS);
    }

    @Test
    void fragmentNotesInputFiles() {
        TexDocument doc = segmenter.segment(TexFixtures.text("fragment-sample.tex"));
        assertThat(doc.notes()).anyMatch(n -> n.contains("experience-details"));
        assertThat(doc.pieces().getFirst()).isInstanceOf(Piece.Fixed.class);
    }

    @Test
    void brokenBracesAreUnsafe() {
        assertThatThrownBy(() -> segmenter.segment(TexFixtures.text("broken-braces.tex")))
                .isInstanceOfSatisfying(CvfitException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.LATEX_UNSAFE_TO_EDIT));
    }

    @Test
    void noCvContent() {
        assertThatThrownBy(() -> segmenter.segment(TexFixtures.text("preamble-only.tex")))
                .isInstanceOfSatisfying(CvfitException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.LATEX_NO_CV_CONTENT));
    }

    @Test
    void capLocksSegmentsBeyondLimit() {
        TexDocument doc = TexFixtures.segmenter(3).segment(TexFixtures.text("article-sample.tex"));
        assertThat(doc.segments().values()).filteredOn(s -> !s.locked()).hasSize(3);
        assertThat(doc.segments().values()).anyMatch(s -> s.lockReason() == Segment.LockReason.CAP);
        assertThat(doc.notes()).anyMatch(n -> n.contains("first part"));
    }

    @Test
    void editsAndReorderAreApplied() {
        String source = TexFixtures.text("article-sample.tex");
        TexDocument doc = segmenter.segment(source);
        Segment bullet = find(doc, "Improved API response times").orElseThrow();
        String out = doc.assemble(Map.of(bullet.id(), "Improved REST API response times by caching reference data."),
                Map.of("G1", List.of("G1.3", "G1.1", "G1.2")));
        assertThat(out).contains("\\item Improved REST API response times by caching reference data.\n  \\item Developed");
        assertThat(out).contains("\\begin{itemize}\n  \\item Improved REST");
        assertThat(segmenter.segment(out).segments()).hasSameSizeAs(doc.segments());
    }

    @Test
    void plainTextStripsMarkup() {
        assertThat(TexSegmenter.plainText("\\textbf{Java} and R\\&D at 50\\% -- done~now"))
                .isEqualTo("Java and R&D at 50% – done now");
    }

    private static Optional<Segment> find(TexDocument doc, String text) {
        return doc.segments().values().stream().filter(s -> s.original().contains(text)).findFirst();
    }

    private static List<Segment> editable(TexDocument doc) {
        return doc.segments().values().stream().filter(x -> !x.locked()).toList();
    }

    private static String headerText(TexDocument doc) {
        return String.join(" ", doc.segments().values().stream().filter(Segment::isHeader).map(Segment::original).toList());
    }

    @Test
    void learnsSectionCommandsDefinedInThePreamble() {
        TexDocument doc = segmenter.segment(TexFixtures.text("custom-section-sample.tex"));
        assertThat(editable(doc)).extracting(Segment::original)
                .anyMatch(t -> t.contains("REST API using FastAPI"));
        assertThat(editable(doc)).extracting(Segment::section).contains("Experience");
        assertThat(headerText(doc)).contains("Jake Ryan").doesNotContain("FastAPI");
    }

    @Test
    void sectionEnvironmentsMarkSections() {
        TexDocument doc = segmenter.segment(TexFixtures.text("rsection-sample.tex"));
        assertThat(editable(doc)).hasSizeGreaterThanOrEqualTo(3);
        assertThat(editable(doc)).extracting(Segment::section).contains("Experience", "Skills");
    }

    @Test
    void withoutAnySectionTheHeaderIsOnlyTheTopBlock() {
        TexDocument doc = segmenter.segment(TexFixtures.text("nosection-sample.tex"));
        assertThat(headerText(doc)).contains("Mona Ali").contains("mona.ali@example.com")
                .doesNotContain("Power BI");
        assertThat(editable(doc)).extracting(Segment::original)
                .anyMatch(t -> t.contains("risk dashboards"));
    }
}
