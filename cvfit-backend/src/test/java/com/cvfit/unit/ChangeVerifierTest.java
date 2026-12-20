package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.power.PowerResult;
import com.cvfit.dto.power.PowerResult.ChangeType;
import com.cvfit.dto.power.ai.PowerExtractOutput;
import com.cvfit.dto.power.ai.PowerRewriteOutput;
import com.cvfit.power.PowerResultAssembler;
import com.cvfit.power.guard.ChangeVerifier;
import com.cvfit.power.guard.CvCorpus;
import com.cvfit.power.guard.FactGuard;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.power.tex.TexEscaper;
import com.cvfit.power.tex.TexSafetyChecker;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.support.Fixtures;
import com.cvfit.support.TexFixtures;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ChangeVerifierTest {

    private final ObjectMapper mapper = JsonMapper.builder().findAndAddModules().build();
    private final ChangeVerifier verifier = new ChangeVerifier(new EvidenceVerifier(), new FactGuard(),
            new TexEscaper(), new TexSafetyChecker());
    private final PowerResultAssembler assembler = new PowerResultAssembler();
    private final String source = TexFixtures.text("article-sample.tex");
    private final TexDocument doc = TexFixtures.segmenter().segment(source);
    private final CvCorpus corpus = new CvCorpus(doc, new ContactRedactor());

    private ChangeVerifier.Verified verify(String fixture) throws Exception {
        PowerExtractOutput extract = mapper.readValue(Fixtures.text("power/extract-valid.json"), PowerExtractOutput.class);
        PowerRewriteOutput rewrite = mapper.readValue(Fixtures.text("power/" + fixture), PowerRewriteOutput.class);
        return verifier.verify(doc, corpus, extract.requirements(), rewrite);
    }

    @Test
    void validOutputIsKeptAndEscaped() throws Exception {
        ChangeVerifier.Verified v = verify("rewrite-valid.json");
        assertThat(v.droppedChanges()).isZero();
        assertThat(v.changes()).extracting(PowerResult.Change::type)
                .containsExactly(ChangeType.REWORD, ChangeType.SURFACE, ChangeType.REWORD, ChangeType.REORDER);
        assertThat(v.changes().getFirst().after()).contains("50\\%").doesNotContain("50%");
        assertThat(v.changes().getFirst().before()).isEqualTo(doc.segments().get("S9").original());
        assertThat(v.coverageBefore()).containsEntry("R4", AssessmentStatus.MET).containsEntry("R5", AssessmentStatus.GAP);
    }

    @Test
    void fabricatedEditsAreDropped() throws Exception {
        ChangeVerifier.Verified v = verify("rewrite-fabricated.json");
        assertThat(v.changes()).singleElement().satisfies(c -> assertThat(c.segmentId()).isEqualTo("S9"));
        assertThat(v.droppedChanges()).isEqualTo(6);
        // MET without a cited non-header segment is downgraded.
        assertThat(v.coverageBefore()).containsEntry("R3", AssessmentStatus.GAP).containsEntry("R4", AssessmentStatus.GAP);
    }

    @Test
    void unsafeLatexIsDroppedButBareSpecialsAreEscaped() throws Exception {
        ChangeVerifier.Verified v = verify("rewrite-unsafe-latex.json");
        assertThat(v.droppedChanges()).isEqualTo(2);
        assertThat(v.changes()).singleElement().satisfies(c -> assertThat(c.after()).contains("department \\& audit"));
    }

    @Test
    void badReordersAndUnknownRequirementsAreDropped() throws Exception {
        ChangeVerifier.Verified v = verify("rewrite-bad-reorder.json");
        assertThat(v.changes()).singleElement().satisfies(c -> {
            assertThat(c.groupId()).isEqualTo("G2");
            assertThat(c.order()).containsExactly("G2.2", "G2.1");
        });
        assertThat(v.droppedChanges()).isEqualTo(4);
    }

    @Test
    void assembledResultIsSafeAndCoverageFollowsTheRule() throws Exception {
        PowerExtractOutput extract = mapper.readValue(Fixtures.text("power/extract-valid.json"), PowerExtractOutput.class);
        ChangeVerifier.Verified v = verify("rewrite-valid.json");
        PowerResult result = assembler.assemble("CLAUDE", doc, extract.requirements(), v);

        String tailored = PowerResultAssembler.apply(doc, result.changes());
        TexDocument reparsed = TexFixtures.segmenter().segment(tailored);
        assertThat(reparsed.segments()).hasSameSizeAs(doc.segments());
        assertThat(tailored).contains("Docker, Git").contains("% secret note")
                .contains("jane.doe@example.com \\textbar{} +971 50 123 4567");
        assertThat(PowerResultAssembler.apply(doc, java.util.List.of())).isEqualTo(source);

        Map<String, PowerResult.RequirementCoverage> byId = new java.util.HashMap<>();
        result.requirements().forEach(r -> byId.put(r.id(), r));
        assertThat(byId.get("R1").after()).isEqualTo(AssessmentStatus.MET);     // PARTIAL + change
        assertThat(byId.get("R3").after()).isEqualTo(AssessmentStatus.MET);
        assertThat(byId.get("R5").after()).isEqualTo(AssessmentStatus.GAP);     // gap, untouched
        assertThat(result.gaps()).extracting(PowerResult.PowerGap::requirementId).containsExactly("R5");
        assertThat(result.gaps().getFirst().suggestion()).contains("Kafka");
        assertThat(result.summary().addressedBefore()).isEqualTo(5);
        assertThat(result.summary().addressedAfter()).isEqualTo(5);
        assertThat(result.summary().changes()).isEqualTo(4);
        assertThat(result.document().pieces()).isNotEmpty();
    }

    @Test
    void noChangesNote() throws Exception {
        PowerExtractOutput extract = mapper.readValue(Fixtures.text("power/extract-valid.json"), PowerExtractOutput.class);
        PowerResult result = assembler.assemble("CLAUDE", doc, extract.requirements(),
                new ChangeVerifier.Verified(java.util.List.of(), 3, Map.of(), Map.of()));
        assertThat(result.notes()).contains(PowerResultAssembler.NO_CHANGES_NOTE);
        assertThat(result.gaps()).hasSize(6);
        assertThat(result.gaps()).allMatch(g -> !g.suggestion().isBlank());
    }
}
