package com.cvfit.service;

import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.CandidateProfile;
import com.cvfit.dto.Gap;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.IntroParagraph;
import com.cvfit.dto.JobProfile;
import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.MatchedRequirement;
import com.cvfit.dto.Suggestion;
import com.cvfit.dto.SuggestionType;
import com.cvfit.dto.ai.CategoryRationale;
import com.cvfit.dto.ai.RequirementAssessment;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.scoring.KeywordMatcher;
import com.cvfit.scoring.ScoringService;
import com.cvfit.scoring.ScoringService.ScoredRequirement;
import com.cvfit.scoring.TextNormalizer;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Turns validated profiles + assessments into the final result: evidence verification against
 * the (redacted) CV text, keyword check and deterministic scoring. Used by every option, so a
 * pasted manual answer is treated exactly like provider output (FR-011, FR-018).
 */
@Component
public class ResultAssembler {

    public static final int MAX_SUGGESTIONS = 10;
    static final String UNVERIFIED_NOTE = "Supporting evidence for this requirement could not be found in your CV.";

    private final EvidenceVerifier evidenceVerifier;
    private final KeywordMatcher keywordMatcher;
    private final ScoringService scoring;
    private final IntroValidator introValidator;

    public ResultAssembler(EvidenceVerifier evidenceVerifier, KeywordMatcher keywordMatcher, ScoringService scoring,
                           IntroValidator introValidator) {
        this.evidenceVerifier = evidenceVerifier;
        this.keywordMatcher = keywordMatcher;
        this.scoring = scoring;
        this.introValidator = introValidator;
    }

    public AnalysisResult assemble(String cvText, CandidateProfile candidate, JobProfile job,
                                   List<RequirementAssessment> assessments, List<CategoryRationale> rationales,
                                   List<Suggestion> rawSuggestions, String introText, IntroOptions options,
                                   AnalysisOptionId option) {
        String normalizedCv = TextNormalizer.normalize(cvText);
        Map<String, RequirementAssessment> byId = assessments.stream()
                .collect(Collectors.toMap(RequirementAssessment::requirementId, Function.identity(), (a, b) -> a));
        List<ScoredRequirement> scored = new ArrayList<>();
        List<MatchedRequirement> matched = new ArrayList<>();
        List<Gap> gaps = new ArrayList<>();
        Set<String> verifiedMet = new HashSet<>();
        int unverified = 0;
        for (JobRequirement req : job.requirements()) {
            RequirementAssessment a = byId.get(req.id());
            AssessmentStatus status = a.status();
            if (status != AssessmentStatus.GAP && !evidenceVerifier.isVerified(a.cvEvidence(), normalizedCv)) {
                status = AssessmentStatus.GAP;
                unverified++;
            }
            scored.add(new ScoredRequirement(req, status));
            if (status == AssessmentStatus.GAP) {
                String note = a.status() == AssessmentStatus.GAP ? a.note() : UNVERIFIED_NOTE;
                gaps.add(new Gap(req.id(), req.text(), req.priority(), note));
            } else {
                matched.add(new MatchedRequirement(req.id(), req.text(), req.priority(), status, a.cvEvidence()));
                if (status == AssessmentStatus.MET) {
                    verifiedMet.add(req.id());
                }
            }
        }
        KeywordMatcher.Result keywords = keywordMatcher.match(job.keywords(), normalizedCv);
        ScoringService.Result score = scoring.score(scored, keywords, rationales);
        List<Suggestion> suggestions = rawSuggestions.stream()
                .filter(s -> !(s.type() == SuggestionType.ADD_IF_TRUE && verifiedMet.contains(s.relatedRequirementId())))
                .limit(MAX_SUGGESTIONS)
                .toList();
        IntroParagraph intro = new IntroParagraph(introValidator.clean(introText), options);
        return new AnalysisResult(score.overallScore(), score.capApplied(), score.capReason(), score.breakdown(),
                List.copyOf(matched), List.copyOf(gaps), suggestions, keywords.missing(), intro, candidate, job,
                option, unverified);
    }
}
