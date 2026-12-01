package com.cvfit.service;

import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.dto.IntroParagraph;
import com.cvfit.dto.IntroRequest;
import com.cvfit.dto.ai.IntroText;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.HashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** Regenerates the intro paragraph from client-held profiles (US3, research R7). Stateless. */
@Service
public class IntroService {

    static final double TEMPERATURE = 0.7;
    private static final Logger log = LoggerFactory.getLogger(IntroService.class);

    private final PromptLoader prompts;
    private final StructuredAiCaller ai;
    private final com.cvfit.client.AiClientRegistry registry;
    private final IntroValidator introValidator;
    private final ObjectMapper objectMapper;

    public IntroService(PromptLoader prompts, StructuredAiCaller ai, com.cvfit.client.AiClientRegistry registry,
                        IntroValidator introValidator, ObjectMapper objectMapper) {
        this.prompts = prompts;
        this.ai = ai;
        this.registry = registry;
        this.introValidator = introValidator;
        this.objectMapper = objectMapper;
    }

    public IntroParagraph regenerate(com.cvfit.options.AnalysisOptionId option, IntroRequest request) {
        try {
            return doRegenerate(option, request);
        } catch (com.cvfit.error.CvfitException e) {
            throw e.withOption(option.name());
        }
    }

    private IntroParagraph doRegenerate(com.cvfit.options.AnalysisOptionId option, IntroRequest request) {
        long start = System.nanoTime();
        Map<String, String> vars = new HashMap<>(PromptVars.introOptions(request.options()));
        vars.put("candidateProfileJson", toJson(request.candidateProfile()));
        vars.put("jobProfileJson", toJson(request.jobProfile()));
        AiPrompt prompt = prompts.build("intro-v1", vars, TEMPERATURE, 1000);
        IntroText out = ai.call(registry.forOption(option), prompt, IntroText.class,
                t -> introValidator.violation(t.text(), request.options()));
        log.info("Intro regenerated: option={} language={} lines={} durationMs={}", option, request.options().language(),
                request.options().lines(), (System.nanoTime() - start) / 1_000_000);
        return new IntroParagraph(introValidator.clean(out.text()), request.options());
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize profile", e);
        }
    }
}
