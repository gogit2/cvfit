package com.cvfit.dto;

import com.cvfit.options.AnalysisOptionId;
import java.util.List;

/** Response of POST /api/v1/analyses (contracts/openapi.yaml). */
public record AnalysisResult(
        int overallScore,
        boolean capApplied,
        String capReason,
        List<CategoryScore> breakdown,
        List<MatchedRequirement> matched,
        List<Gap> gaps,
        List<Suggestion> suggestions,
        List<String> missingKeywords,
        IntroParagraph intro,
        CandidateProfile candidateProfile,
        JobProfile jobProfile,
        AnalysisOptionId option,
        int unverifiedCitations) {
}
