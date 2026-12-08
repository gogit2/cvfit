package com.cvfit.manual;

import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.IntroParagraph;
import com.cvfit.dto.ManualAnalysisRequest;
import com.cvfit.dto.ManualAnswer;
import com.cvfit.dto.ManualIntroPromptRequest;
import com.cvfit.dto.ManualIntroRequest;
import com.cvfit.dto.ManualPrompt;
import com.cvfit.dto.ai.IntroText;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.extraction.CvTextExtractor;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.service.IntroValidator;
import com.cvfit.service.JobDescriptionValidator;
import com.cvfit.service.ResultAssembler;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * "Use your own AI" / "Open in Claude" (US2, US3): builds the copy-paste prompt and turns a pasted
 * answer into normal results. Never calls an AI provider and keeps no state (FR-009, FR-021).
 */
@Service
public class ManualService {

    public static final int DESKTOP_PREFILL_MAX_CHARS = 12_000;
    public static final String CLAUDE_DESKTOP_NEW = "claude://claude.ai/new";
    public static final String CLAUDE_WEB_NEW = "https://claude.ai/new";
    private static final Logger log = LoggerFactory.getLogger(ManualService.class);

    private final JobDescriptionValidator jdValidator;
    private final CvTextExtractor textExtractor;
    private final ContactRedactor redactor;
    private final PromptLoader prompts;
    private final ManualAnswerParser parser;
    private final ResultAssembler assembler;
    private final IntroValidator introValidator;
    private final ObjectMapper objectMapper;

    public ManualService(JobDescriptionValidator jdValidator, CvTextExtractor textExtractor, ContactRedactor redactor,
                         PromptLoader prompts, ManualAnswerParser parser, ResultAssembler assembler,
                         IntroValidator introValidator, ObjectMapper objectMapper) {
        this.jdValidator = jdValidator;
        this.textExtractor = textExtractor;
        this.redactor = redactor;
        this.prompts = prompts;
        this.parser = parser;
        this.assembler = assembler;
        this.introValidator = introValidator;
        this.objectMapper = objectMapper;
    }

    public ManualPrompt buildPrompt(byte[] cvBytes, String jobDescription, IntroOptions introOptions) {
        IntroOptions options = introOptions == null ? IntroOptions.DEFAULT : introOptions;
        String jd = jdValidator.validate(jobDescription);
        String cvText = redactor.redact(textExtractor.extract(cvBytes));
        Map<String, String> vars = new HashMap<>(com.cvfit.service.PromptVarsAccess.introOptions(options));
        vars.put("cvText", cvText);
        vars.put("jobDescription", jd);
        String prompt = asSingleMessage(prompts.build("manual-v1", vars, 0, 0));
        log.info("Manual prompt built: cvChars={} jdChars={} promptChars={}", cvText.length(), jd.length(),
                prompt.length());
        return new ManualPrompt(prompt, cvText, options, desktopUrl(prompt), CLAUDE_WEB_NEW, prompt.length());
    }

    public AnalysisResult analyze(AnalysisOptionId option, ManualAnalysisRequest request) {
        String cvText = request.cvText();
        if (cvText == null || cvText.chars().filter(c -> !Character.isWhitespace(c)).count()
                < CvTextExtractor.MIN_NON_WHITESPACE_CHARS) {
            throw new CvfitException(ErrorCode.EMPTY_CV_TEXT);
        }
        if (cvText.length() > CvTextExtractor.MAX_TEXT_CHARS) {
            throw new CvfitException(ErrorCode.MANUAL_ANSWER_TOO_LONG);
        }
        IntroOptions options = request.introOptions() == null ? IntroOptions.DEFAULT : request.introOptions();
        ManualAnswer answer = parser.parseAnalysis(request.answer(), options);
        AnalysisResult result = assembler.assemble(cvText, answer.candidateProfile(), answer.jobProfile(),
                answer.assessments(), answer.categoryRationales(), answer.suggestions(), answer.intro().text(),
                options, option);
        log.info("Manual analysis done: option={} requirements={} matched={} gaps={} unverifiedEvidence={} overall={}",
                option, answer.jobProfile().requirements().size(), result.matched().size(), result.gaps().size(),
                result.unverifiedCitations(), result.overallScore());
        return result;
    }

    public String buildIntroPrompt(ManualIntroPromptRequest request) {
        Map<String, String> vars = new HashMap<>(com.cvfit.service.PromptVarsAccess.introOptions(request.options()));
        vars.put("candidateProfileJson", toJson(request.candidateProfile()));
        vars.put("jobProfileJson", toJson(request.jobProfile()));
        return asSingleMessage(prompts.build("manual-intro-v1", vars, 0, 0));
    }

    public IntroParagraph intro(ManualIntroRequest request) {
        IntroText text = parser.parseIntro(request.answer(), request.options());
        return new IntroParagraph(introValidator.clean(text.text()), request.options());
    }

    /** One message to paste anywhere: rules first, then the tagged data. */
    public static String asSingleMessage(AiPrompt p) {
        return p.system() + "\n\n" + p.user();
    }

    public static String desktopUrl(String prompt) {
        if (prompt.length() > DESKTOP_PREFILL_MAX_CHARS) {
            return CLAUDE_DESKTOP_NEW;
        }
        return CLAUDE_DESKTOP_NEW + "?q=" + URLEncoder.encode(prompt, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize profile", e);
        }
    }
}
