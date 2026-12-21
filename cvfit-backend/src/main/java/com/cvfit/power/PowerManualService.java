package com.cvfit.power;

import com.cvfit.client.PromptLoader;
import com.cvfit.dto.power.PowerManualPrompt;
import com.cvfit.dto.power.PowerManualResultRequest;
import com.cvfit.dto.power.PowerResult;
import com.cvfit.dto.power.ai.PowerManualAnswer;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.manual.ManualService;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.power.guard.ChangeVerifier;
import com.cvfit.power.guard.CvCorpus;
import com.cvfit.power.tex.TexDetector;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.power.tex.TexSegmenter;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.service.JobDescriptionValidator;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Power my CV with "Use your own AI" / "Open in Claude" (spec 004 US3, research R8). Builds the
 * copy-paste prompt and turns the pasted answer into the same verified result as the server flow.
 * Stateless: the browser sends {@code texSource} back and the server segments it again. Never
 * calls an AI provider; logs counts and sizes only.
 */
@Service
public class PowerManualService {

    private static final Logger log = LoggerFactory.getLogger(PowerManualService.class);

    private final JobDescriptionValidator jdValidator;
    private final TexDetector detector;
    private final TexSegmenter segmenter;
    private final ContactRedactor redactor;
    private final PromptLoader prompts;
    private final PowerAnswerParser parser;
    private final ChangeVerifier verifier;
    private final PowerResultAssembler assembler;
    private final ObjectMapper objectMapper;

    public PowerManualService(JobDescriptionValidator jdValidator, TexDetector detector, TexSegmenter segmenter,
                              ContactRedactor redactor, PromptLoader prompts, PowerAnswerParser parser,
                              ChangeVerifier verifier, PowerResultAssembler assembler, ObjectMapper objectMapper) {
        this.jdValidator = jdValidator;
        this.detector = detector;
        this.segmenter = segmenter;
        this.redactor = redactor;
        this.prompts = prompts;
        this.parser = parser;
        this.verifier = verifier;
        this.assembler = assembler;
        this.objectMapper = objectMapper;
    }

    public PowerManualPrompt buildPrompt(byte[] texBytes, String jobDescription) {
        String jd = jdValidator.validate(jobDescription);
        String texSource = detector.decode(texBytes);
        TexDocument doc = segmenter.segment(texSource);
        CvCorpus corpus = new CvCorpus(doc, redactor);
        Map<String, String> vars = Map.of(
                "jobDescription", jd,
                "segmentsJson", toJson(PowerService.segmentsForAi(doc, corpus)),
                "groupsJson", toJson(PowerService.groupsForAi(doc)));
        String prompt = ManualService.asSingleMessage(prompts.build("power-manual-v1", vars, 0, 0));
        log.info("Power manual prompt built: segments={} sent={} jdChars={} promptChars={}", doc.segments().size(),
                corpus.redactedSegments().size(), jd.length(), prompt.length());
        return new PowerManualPrompt(prompt, texSource, ManualService.desktopUrl(prompt), ManualService.CLAUDE_WEB_NEW,
                prompt.length());
    }

    public PowerResult result(AnalysisOptionId option, PowerManualResultRequest request) {
        String texSource = request.texSource();
        if (texSource != null && texSource.length() > PowerManualResultRequest.MAX_TEX_SOURCE_CHARS) {
            throw new CvfitException(ErrorCode.MANUAL_ANSWER_TOO_LONG);
        }
        TexDocument doc = segmenter.segment(detector.checkText(texSource == null ? "" : texSource));
        CvCorpus corpus = new CvCorpus(doc, redactor);
        PowerManualAnswer answer = parser.parse(request.answer());
        ChangeVerifier.Verified verified = verifier.verify(doc, corpus, answer.requirements(), answer.rewrite());
        PowerResult result = assembler.assemble(option.name(), doc, answer.requirements(), verified);
        log.info("Power manual done: option={} segments={} requirements={} kept={} dropped={}", option,
                doc.segments().size(), answer.requirements().size(), verified.changes().size(),
                verified.droppedChanges());
        return result;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize prompt data", e);
        }
    }
}
