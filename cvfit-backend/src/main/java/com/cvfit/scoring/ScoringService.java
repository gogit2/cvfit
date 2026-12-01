package com.cvfit.scoring;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.CategoryScore;
import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.Priority;
import com.cvfit.dto.RequirementCategory;
import com.cvfit.dto.ScoreCategory;
import com.cvfit.dto.ai.CategoryRationale;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * Computes all scores deterministically (FR-005–FR-007a, research R6). The AI only classifies
 * requirements; it never supplies numbers.
 */
@Service
public class ScoringService {

    public static final int CAP = 75;
    static final Map<ScoreCategory, Double> WEIGHTS = Map.of(
            ScoreCategory.SKILLS, 0.4,
            ScoreCategory.EXPERIENCE, 0.3,
            ScoreCategory.EDUCATION, 0.1,
            ScoreCategory.KEYWORDS, 0.2);
    private static final List<ScoreCategory> ORDER = List.of(
            ScoreCategory.SKILLS, ScoreCategory.EXPERIENCE, ScoreCategory.EDUCATION, ScoreCategory.KEYWORDS);

    /** A requirement with its final status after evidence verification. */
    public record ScoredRequirement(JobRequirement requirement, AssessmentStatus status) {
    }

    public record Result(int overallScore, boolean capApplied, String capReason, List<CategoryScore> breakdown) {
    }

    public Result score(List<ScoredRequirement> requirements, KeywordMatcher.Result keywords,
                        List<CategoryRationale> rationales) {
        Map<ScoreCategory, List<String>> aiReasons = new EnumMap<>(ScoreCategory.class);
        for (CategoryRationale r : rationales) {
            aiReasons.computeIfAbsent(r.category(), k -> new ArrayList<>()).addAll(r.reasons());
        }

        List<CategoryScore> breakdown = new ArrayList<>();
        for (ScoreCategory cat : ORDER) {
            CategoryScore cs = cat == ScoreCategory.KEYWORDS
                    ? keywordScore(keywords, aiReasons.get(cat))
                    : requirementScore(cat, requirements, aiReasons.get(cat));
            breakdown.add(cs);
        }

        double weighted = 0;
        double weightSum = 0;
        for (CategoryScore cs : breakdown) {
            if (cs.assessed()) {
                weighted += cs.weight() * cs.score();
                weightSum += cs.weight();
            }
        }
        int overall = weightSum == 0 ? 0 : (int) Math.round(weighted / weightSum);

        List<String> mustGaps = requirements.stream()
                .filter(r -> r.requirement().priority() == Priority.MUST && r.status() == AssessmentStatus.GAP)
                .map(r -> r.requirement().text())
                .toList();
        boolean capApplied = !mustGaps.isEmpty();
        String capReason = null;
        if (capApplied) {
            overall = Math.min(overall, CAP);
            capReason = "Missing must-have requirement" + (mustGaps.size() > 1 ? "s: " : ": ")
                    + String.join("; ", mustGaps) + ". The overall score is capped at " + CAP + ".";
        }
        return new Result(overall, capApplied, capReason, List.copyOf(breakdown));
    }

    private static CategoryScore requirementScore(ScoreCategory cat, List<ScoredRequirement> all,
                                                  List<String> aiReasons) {
        RequirementCategory rc = RequirementCategory.valueOf(cat.name());
        List<ScoredRequirement> reqs = all.stream().filter(r -> r.requirement().category() == rc).toList();
        double weight = WEIGHTS.get(cat);
        String label = cat.name().toLowerCase();
        if (reqs.isEmpty()) {
            return new CategoryScore(cat, null, weight, false,
                    List.of("The job description states no " + label + " requirements."));
        }
        double num = 0;
        double den = 0;
        for (ScoredRequirement r : reqs) {
            int w = r.requirement().priority() == Priority.MUST ? 2 : 1;
            num += w * points(r.status());
            den += w;
        }
        int score = (int) Math.round(100 * num / den);
        List<String> reasons = new ArrayList<>();
        reasons.add(countReason(reqs, label));
        addAiReasons(reasons, aiReasons);
        return new CategoryScore(cat, score, weight, true, List.copyOf(reasons));
    }

    private static CategoryScore keywordScore(KeywordMatcher.Result keywords, List<String> aiReasons) {
        double weight = WEIGHTS.get(ScoreCategory.KEYWORDS);
        if (keywords.total() == 0) {
            return new CategoryScore(ScoreCategory.KEYWORDS, null, weight, false,
                    List.of("No important keywords were identified in the job description."));
        }
        int score = (int) Math.round(100.0 * keywords.found().size() / keywords.total());
        List<String> reasons = new ArrayList<>();
        reasons.add(keywords.found().size() + " of " + keywords.total()
                + " important job keywords appear in your CV.");
        addAiReasons(reasons, aiReasons);
        return new CategoryScore(ScoreCategory.KEYWORDS, score, weight, true, List.copyOf(reasons));
    }

    static double points(AssessmentStatus status) {
        return switch (status) {
            case MET -> 1.0;
            case PARTIAL -> 0.5;
            case GAP -> 0.0;
        };
    }

    private static String countReason(List<ScoredRequirement> reqs, String label) {
        StringBuilder sb = new StringBuilder();
        appendCount(sb, reqs, Priority.MUST, "must-have");
        appendCount(sb, reqs, Priority.NICE, "nice-to-have");
        long partial = reqs.stream().filter(r -> r.status() == AssessmentStatus.PARTIAL).count();
        sb.append(' ').append(label).append(" requirements met");
        if (partial > 0) {
            sb.append(" (").append(partial).append(" partially)");
        }
        return sb.append('.').toString();
    }

    private static void appendCount(StringBuilder sb, List<ScoredRequirement> reqs, Priority p, String name) {
        List<ScoredRequirement> group = reqs.stream().filter(r -> r.requirement().priority() == p).toList();
        if (group.isEmpty()) {
            return;
        }
        long met = group.stream().filter(r -> r.status() != AssessmentStatus.GAP).count();
        if (!sb.isEmpty()) {
            sb.append(" and ");
        }
        sb.append(met).append(" of ").append(group.size()).append(' ').append(name);
    }

    private static void addAiReasons(List<String> reasons, List<String> aiReasons) {
        if (aiReasons != null) {
            aiReasons.stream().limit(2).forEach(reasons::add);
        }
    }
}
