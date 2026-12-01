package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.CategoryScore;
import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.Priority;
import com.cvfit.dto.RequirementCategory;
import com.cvfit.dto.ScoreCategory;
import com.cvfit.dto.ai.CategoryRationale;
import com.cvfit.scoring.KeywordMatcher;
import com.cvfit.scoring.ScoringService;
import com.cvfit.scoring.ScoringService.ScoredRequirement;
import java.util.List;
import org.junit.jupiter.api.Test;

class ScoringServiceTest {

    private final ScoringService scoring = new ScoringService();

    private static ScoredRequirement r(String id, RequirementCategory c, Priority p, AssessmentStatus s) {
        return new ScoredRequirement(new JobRequirement(id, "Requirement " + id, c, p), s);
    }

    private static KeywordMatcher.Result kw(int found, int missing) {
        return new KeywordMatcher.Result(
                java.util.stream.IntStream.range(0, found).mapToObj(i -> "f" + i).toList(),
                java.util.stream.IntStream.range(0, missing).mapToObj(i -> "m" + i).toList());
    }

    private static CategoryScore cat(ScoringService.Result r, ScoreCategory c) {
        return r.breakdown().stream().filter(x -> x.category() == c).findFirst().orElseThrow();
    }

    /** Mirrors the match-valid fixture: skills 80, experience 100, education 100, keywords 60. */
    @Test
    void weightedOverallWithMustWeighting() {
        ScoringService.Result res = scoring.score(List.of(
                r("R1", RequirementCategory.EXPERIENCE, Priority.MUST, AssessmentStatus.MET),
                r("R2", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R3", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R4", RequirementCategory.SKILLS, Priority.NICE, AssessmentStatus.GAP),
                r("R5", RequirementCategory.EDUCATION, Priority.NICE, AssessmentStatus.MET)),
                kw(3, 2), List.of());
        assertThat(cat(res, ScoreCategory.SKILLS).score()).isEqualTo(80);   // (2+2+0)/(2+2+1)
        assertThat(cat(res, ScoreCategory.EXPERIENCE).score()).isEqualTo(100);
        assertThat(cat(res, ScoreCategory.EDUCATION).score()).isEqualTo(100);
        assertThat(cat(res, ScoreCategory.KEYWORDS).score()).isEqualTo(60);
        assertThat(res.overallScore()).isEqualTo(84);                      // .4*80+.3*100+.1*100+.2*60
        assertThat(res.capApplied()).isFalse();
        assertThat(res.capReason()).isNull();
        assertThat(res.breakdown()).extracting(CategoryScore::weight).containsExactly(0.4, 0.3, 0.1, 0.2);
    }

    @Test
    void partialCountsHalf() {
        ScoringService.Result res = scoring.score(List.of(
                r("R1", RequirementCategory.SKILLS, Priority.NICE, AssessmentStatus.PARTIAL)), kw(0, 0), List.of());
        assertThat(cat(res, ScoreCategory.SKILLS).score()).isEqualTo(50);
    }

    @Test
    void partialMustDoesNotTriggerCap() {
        ScoringService.Result res = scoring.score(List.of(
                r("R1", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.PARTIAL)), kw(1, 0), List.of());
        assertThat(res.capApplied()).isFalse();
    }

    @Test
    void mustGapCapsAt75WithReason() {
        ScoringService.Result res = scoring.score(List.of(
                r("R1", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R2", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R3", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R4", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R5", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R6", RequirementCategory.EXPERIENCE, Priority.MUST, AssessmentStatus.MET),
                r("R7", RequirementCategory.EXPERIENCE, Priority.MUST, AssessmentStatus.MET),
                r("R8", RequirementCategory.EXPERIENCE, Priority.MUST, AssessmentStatus.MET),
                r("R9", RequirementCategory.EXPERIENCE, Priority.MUST, AssessmentStatus.GAP),
                r("R10", RequirementCategory.EDUCATION, Priority.NICE, AssessmentStatus.MET)),
                kw(5, 0), List.of());
        // Uncapped: .4*100 + .3*75 + .1*100 + .2*100 = 92.5 -> 93 (half-up), capped to 75
        assertThat(res.overallScore()).isEqualTo(75);
        assertThat(res.capApplied()).isTrue();
        assertThat(res.capReason()).contains("Requirement R9").contains("75");
    }

    @Test
    void unassessedCategoryExcludedAndWeightsRenormalized() {
        ScoringService.Result res = scoring.score(List.of(
                r("R1", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R2", RequirementCategory.EXPERIENCE, Priority.MUST, AssessmentStatus.PARTIAL)),
                kw(0, 0), List.of());
        CategoryScore edu = cat(res, ScoreCategory.EDUCATION);
        assertThat(edu.assessed()).isFalse();
        assertThat(edu.score()).isNull();
        assertThat(edu.reasons()).hasSize(1);
        assertThat(cat(res, ScoreCategory.KEYWORDS).assessed()).isFalse();
        // (.4*100 + .3*50) / .7 = 78.57 -> 79
        assertThat(res.overallScore()).isEqualTo(79);
    }

    @Test
    void reasonsComputedFirstThenUpToTwoAiReasons() {
        ScoringService.Result res = scoring.score(List.of(
                r("R1", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R2", RequirementCategory.SKILLS, Priority.NICE, AssessmentStatus.PARTIAL)),
                kw(1, 1), List.of(new CategoryRationale(ScoreCategory.SKILLS, List.of("AI one", "AI two"))));
        List<String> reasons = cat(res, ScoreCategory.SKILLS).reasons();
        assertThat(reasons).hasSize(3);
        assertThat(reasons.get(0)).isEqualTo("1 of 1 must-have and 1 of 1 nice-to-have skills requirements met (1 partially).");
        assertThat(reasons.subList(1, 3)).containsExactly("AI one", "AI two");
        assertThat(cat(res, ScoreCategory.KEYWORDS).reasons().get(0)).isEqualTo("1 of 2 important job keywords appear in your CV.");
        res.breakdown().stream().filter(CategoryScore::assessed)
                .forEach(c -> assertThat(c.reasons()).isNotEmpty().hasSizeLessThanOrEqualTo(3));
    }

    @Test
    void deterministic() {
        List<ScoredRequirement> reqs = List.of(
                r("R1", RequirementCategory.SKILLS, Priority.MUST, AssessmentStatus.MET),
                r("R2", RequirementCategory.EXPERIENCE, Priority.NICE, AssessmentStatus.GAP));
        assertThat(scoring.score(reqs, kw(2, 3), List.of())).isEqualTo(scoring.score(reqs, kw(2, 3), List.of()));
    }
}
