package com.cvfit.service;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.JobProfile;
import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.Suggestion;
import com.cvfit.dto.SuggestionType;
import com.cvfit.dto.ai.RequirementAssessment;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Cross-checks a match answer against its job profile; shared by server-side and manual analyses
 * (constitution IV: same validation for every option). Returns a violation, never user content.
 */
@Component
public class MatchValidator {

    public enum Reason { UNKNOWN_REQUIREMENT, INCOMPLETE_ASSESSMENTS, INTRO_LINES }

    public record Violation(Reason reason, String message) {
    }

    private final IntroValidator introValidator;

    public MatchValidator(IntroValidator introValidator) {
        this.introValidator = introValidator;
    }

    public Violation check(List<RequirementAssessment> assessments, List<Suggestion> suggestions, String introText,
                           JobProfile job, IntroOptions options) {
        Set<String> ids = job.requirements().stream().map(JobRequirement::id).collect(Collectors.toSet());
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (RequirementAssessment a : assessments) {
            if (!ids.contains(a.requirementId())) {
                return new Violation(Reason.UNKNOWN_REQUIREMENT, "assessment references unknown requirementId");
            }
            counts.merge(a.requirementId(), 1, Integer::sum);
            if (a.status() != AssessmentStatus.GAP && (a.cvEvidence() == null || a.cvEvidence().isBlank())) {
                return new Violation(Reason.INCOMPLETE_ASSESSMENTS, "cvEvidence is required for MET and PARTIAL");
            }
        }
        if (counts.size() != ids.size() || counts.values().stream().anyMatch(c -> c != 1)) {
            return new Violation(Reason.INCOMPLETE_ASSESSMENTS, "there must be exactly one assessment per requirement");
        }
        for (Suggestion s : suggestions) {
            if (s.type() == SuggestionType.ADD_IF_TRUE
                    && (s.relatedRequirementId() == null || !ids.contains(s.relatedRequirementId()))) {
                return new Violation(Reason.UNKNOWN_REQUIREMENT,
                        "ADD_IF_TRUE suggestions must reference an existing requirementId");
            }
            if (s.relatedRequirementId() != null && !ids.contains(s.relatedRequirementId())) {
                return new Violation(Reason.UNKNOWN_REQUIREMENT, "suggestion references unknown requirementId");
            }
        }
        String intro = introValidator.violation(introText, options);
        return intro == null ? null : new Violation(Reason.INTRO_LINES, intro);
    }
}
