package com.cvfit.jobs;

import com.cvfit.client.AiClientRegistry;
import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.JobSearchProperties;
import com.cvfit.dto.jobs.JobSeekerProfile;
import com.cvfit.dto.jobs.SearchPlan;
import com.cvfit.dto.jobs.ai.JobPlanOutput;
import com.cvfit.error.CvfitException;
import com.cvfit.extraction.CvTextExtractor;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.scoring.TextNormalizer;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** CV → search words and a job-related profile (FR-001). Anything not found in the CV is dropped. */
@Service
public class SearchPlanService {

    private static final Logger log = LoggerFactory.getLogger(SearchPlanService.class);

    private final CvTextExtractor textExtractor;
    private final ContactRedactor redactor;
    private final PromptLoader prompts;
    private final StructuredAiCaller ai;
    private final AiClientRegistry registry;
    private final EvidenceVerifier evidence;
    private final JobBoardCatalog boards;
    private final JobSearchProperties properties;

    public SearchPlanService(CvTextExtractor textExtractor, ContactRedactor redactor, PromptLoader prompts,
                             StructuredAiCaller ai, AiClientRegistry registry, EvidenceVerifier evidence,
                             JobBoardCatalog boards, JobSearchProperties properties) {
        this.textExtractor = textExtractor;
        this.redactor = redactor;
        this.prompts = prompts;
        this.ai = ai;
        this.registry = registry;
        this.evidence = evidence;
        this.boards = boards;
        this.properties = properties;
    }

    public SearchPlan plan(AnalysisOptionId option, byte[] cvBytes) {
        String cvText = redactor.redact(textExtractor.extract(cvBytes));
        try {
            AiPrompt prompt = prompts.build("job-plan-v1", Map.of("cvText", cvText), 0.0, 4000)
                    .withTimeout(properties.aiTimeoutSeconds()).withModel(properties.model());
            JobPlanOutput out = ai.call(registry.forOption(option), prompt, JobPlanOutput.class, x -> null);
            String cv = TextNormalizer.normalize(cvText);
            List<String> skills = out.skills().stream()
                    .filter(s -> evidence.isVerified(s.evidence(), cv)).map(JobPlanOutput.Skill::name).distinct().toList();
            List<String> titles = out.titles().stream().filter(t -> evidence.isVerified(t, cv)).distinct().toList();
            List<String> languages = out.languages().stream().filter(l -> evidence.isVerified(l, cv)).distinct().toList();
            String headline = evidence.isVerified(out.headline(), cv) ? out.headline() : null;
            List<String> terms = out.searchTerms().stream().map(String::strip)
                    .filter(t -> allWordsIn(t, cv)).distinct().toList();
            if (terms.isEmpty()) {
                terms = titles.stream().filter(t -> t.length() >= 2 && t.length() <= 80).limit(3).toList();
            }
            log.info("Job plan done: option={} cvChars={} skills={} terms={}", option, cvText.length(), skills.size(),
                    terms.size());
            return new SearchPlan(new JobSeekerProfile(headline, out.totalYearsExperience(), skills, titles, languages),
                    terms, boards.infos());
        } catch (CvfitException e) {
            throw e.withOption(option.name());
        }
    }

    /** Every word of a search term must appear in the CV, so the AI can't add skills. */
    private static boolean allWordsIn(String term, String normalizedCv) {
        String padded = " " + normalizedCv + " ";
        String normalized = TextNormalizer.normalize(term);
        return !normalized.isEmpty()
                && Arrays.stream(normalized.split(" ")).allMatch(w -> padded.contains(" " + w + " "));
    }
}
