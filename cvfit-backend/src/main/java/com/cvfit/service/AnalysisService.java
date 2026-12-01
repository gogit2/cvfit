package com.cvfit.service;

import com.cvfit.client.AiClient;
import com.cvfit.client.AiClientRegistry;
import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.CandidateProfile;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.JobProfile;
import com.cvfit.dto.ai.ExtractionOutput;
import com.cvfit.dto.ai.MatchOutput;
import com.cvfit.error.CvfitException;
import com.cvfit.extraction.CvTextExtractor;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.privacy.ContactRedactor;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Orchestrates one stateless server-side analysis: validate → extract text → redact contact
 * details → AI extract → AI match → verify evidence + score (ResultAssembler). Nothing is stored;
 * only sizes, counts and durations are logged.
 */
@Service
public class AnalysisService {

    private static final Logger log = LoggerFactory.getLogger(AnalysisService.class);

    private final JobDescriptionValidator jdValidator;
    private final CvTextExtractor textExtractor;
    private final ContactRedactor redactor;
    private final PromptLoader prompts;
    private final StructuredAiCaller ai;
    private final AiClientRegistry registry;
    private final MatchValidator matchValidator;
    private final ResultAssembler assembler;
    private final ObjectMapper objectMapper;

    public AnalysisService(JobDescriptionValidator jdValidator, CvTextExtractor textExtractor, ContactRedactor redactor,
                           PromptLoader prompts, StructuredAiCaller ai, AiClientRegistry registry,
                           MatchValidator matchValidator, ResultAssembler assembler, ObjectMapper objectMapper) {
        this.jdValidator = jdValidator;
        this.textExtractor = textExtractor;
        this.redactor = redactor;
        this.prompts = prompts;
        this.ai = ai;
        this.registry = registry;
        this.matchValidator = matchValidator;
        this.assembler = assembler;
        this.objectMapper = objectMapper;
    }

    public AnalysisResult analyze(AnalysisOptionId option, byte[] cvBytes, String jobDescription,
                                  IntroOptions introOptions) {
        long start = System.nanoTime();
        AiClient client = registry.forOption(option);
        IntroOptions options = introOptions == null ? IntroOptions.DEFAULT : introOptions;
        String jd = jdValidator.validate(jobDescription);
        String cvText = redactor.redact(textExtractor.extract(cvBytes));
        try {
            // Step 1: extraction (raw text → structured profiles)
            AiPrompt extractPrompt = prompts.build("extract-v1",
                    Map.of("cvText", cvText, "jobDescription", jd), 0.0, 8000);
            ExtractionOutput extraction = ai.call(client, extractPrompt, ExtractionOutput.class, x -> null);
            CandidateProfile candidate = extraction.candidateProfile();
            JobProfile job = extraction.jobProfile();

            // Step 2: matching + intro (profiles only, never raw text)
            Map<String, String> vars = new HashMap<>(PromptVars.introOptions(options));
            vars.put("candidateProfileJson", toJson(candidate));
            vars.put("jobProfileJson", toJson(job));
            AiPrompt matchPrompt = prompts.build("match-v1", vars, 0.0, 6000);
            MatchOutput match = ai.call(client, matchPrompt, MatchOutput.class, m -> {
                MatchValidator.Violation v = matchValidator.check(m.assessments(), m.suggestions(), m.intro().text(),
                        job, options);
                return v == null ? null : v.message();
            });

            AnalysisResult result = assembler.assemble(cvText, candidate, job, match.assessments(),
                    match.categoryRationales(), match.suggestions(), match.intro().text(), options, option);
            log.info("Analysis done: option={} cvChars={} jdChars={} requirements={} matched={} gaps={} "
                            + "unverifiedEvidence={} overall={} durationMs={}", option, cvText.length(), jd.length(),
                    job.requirements().size(), result.matched().size(), result.gaps().size(),
                    result.unverifiedCitations(), result.overallScore(), (System.nanoTime() - start) / 1_000_000);
            return result;
        } catch (CvfitException e) {
            throw e.withOption(option.name());
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize profile", e);
        }
    }
}
