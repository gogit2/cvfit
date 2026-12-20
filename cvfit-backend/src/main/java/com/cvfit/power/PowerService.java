package com.cvfit.power;

import com.cvfit.client.AiClient;
import com.cvfit.client.AiClientRegistry;
import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.PowerProperties;
import com.cvfit.dto.power.PowerResult;
import com.cvfit.dto.power.ai.PowerExtractOutput;
import com.cvfit.dto.power.ai.PowerRewriteOutput;
import com.cvfit.error.CvfitException;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.power.guard.ChangeVerifier;
import com.cvfit.power.guard.CvCorpus;
import com.cvfit.power.tex.Group;
import com.cvfit.power.tex.Piece;
import com.cvfit.power.tex.Segment;
import com.cvfit.power.tex.TexDetector;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.power.tex.TexSegmenter;
import com.cvfit.privacy.ContactRedactor;
import com.cvfit.service.JobDescriptionValidator;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Power my CV with a server-side AI option (spec 004 US1): validate → decode → segment → redact →
 * AI step 1 (job requirements from the JD only) → AI step 2 (rewrite from structured JSON only) →
 * verify every change → assemble. The raw file and the preamble are never sent; nothing is stored;
 * only counts, sizes and durations are logged.
 */
@Service
public class PowerService {

    private static final Logger log = LoggerFactory.getLogger(PowerService.class);

    private final JobDescriptionValidator jdValidator;
    private final TexDetector detector;
    private final TexSegmenter segmenter;
    private final ContactRedactor redactor;
    private final PromptLoader prompts;
    private final StructuredAiCaller ai;
    private final AiClientRegistry registry;
    private final ChangeVerifier verifier;
    private final PowerResultAssembler assembler;
    private final ObjectMapper objectMapper;
    private final PowerProperties properties;

    public PowerService(JobDescriptionValidator jdValidator, TexDetector detector, TexSegmenter segmenter,
                        ContactRedactor redactor, PromptLoader prompts, StructuredAiCaller ai,
                        AiClientRegistry registry, ChangeVerifier verifier, PowerResultAssembler assembler,
                        ObjectMapper objectMapper, PowerProperties properties) {
        this.jdValidator = jdValidator;
        this.detector = detector;
        this.segmenter = segmenter;
        this.redactor = redactor;
        this.prompts = prompts;
        this.ai = ai;
        this.registry = registry;
        this.verifier = verifier;
        this.assembler = assembler;
        this.objectMapper = objectMapper;
        this.properties = properties;
    }

    public PowerResult tailor(AnalysisOptionId option, byte[] texBytes, String jobDescription) {
        long start = System.nanoTime();
        AiClient client = registry.forOption(option);
        String jd = jdValidator.validate(jobDescription);
        TexDocument doc = segmenter.segment(detector.decode(texBytes));
        CvCorpus corpus = new CvCorpus(doc, redactor);
        try {
            AiPrompt extractPrompt = prompts.build("power-extract-v1", Map.of("jobDescription", jd), 0.0, 4000);
            PowerExtractOutput extract = ai.call(client, extractPrompt, PowerExtractOutput.class, x -> null);

            Map<String, String> vars = Map.of(
                    "requirementsJson", toJson(extract.requirements()),
                    "segmentsJson", toJson(segmentsForAi(doc, corpus)),
                    "groupsJson", toJson(groupsForAi(doc)));
            AiPrompt rewritePrompt = prompts.build("power-rewrite-v1", vars, 0.2, 12000)
                    .withTimeout(properties.aiTimeoutSeconds());
            PowerRewriteOutput rewrite = ai.call(client, rewritePrompt, PowerRewriteOutput.class, x -> null);

            ChangeVerifier.Verified verified = verifier.verify(doc, corpus, extract.requirements(), rewrite);
            PowerResult result = assembler.assemble(option.name(), doc, extract.requirements(), verified);
            log.info("Power done: option={} segments={} sent={} requirements={} kept={} dropped={} durationMs={}",
                    option, doc.segments().size(), corpus.redactedSegments().size(), extract.requirements().size(),
                    verified.changes().size(), verified.droppedChanges(), (System.nanoTime() - start) / 1_000_000);
            return result;
        } catch (CvfitException e) {
            throw e.withOption(option.name());
        }
    }

    /** Segment JSON for prompts: non-header segments only, contact details redacted. */
    static List<Map<String, Object>> segmentsForAi(TexDocument doc, CvCorpus corpus) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Segment s : doc.segments().values()) {
            String text = corpus.redactedSegments().get(s.id());
            if (text == null) {
                continue;
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.id());
            m.put("kind", s.kind().name());
            m.put("section", s.section());
            m.put("locked", s.locked());
            m.put("text", text);
            out.add(m);
        }
        return out;
    }

    /** Group JSON for prompts: item ids with the segment ids they contain. */
    static List<Map<String, Object>> groupsForAi(TexDocument doc) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Group g : doc.groups().values()) {
            List<Map<String, Object>> items = new ArrayList<>();
            for (Group.GroupItem item : g.items()) {
                List<String> ids = new ArrayList<>();
                collectSegments(doc, item.pieces(), ids);
                items.add(Map.of("id", item.id(), "segmentIds", ids));
            }
            out.add(Map.of("id", g.id(), "items", items));
        }
        return out;
    }

    private static void collectSegments(TexDocument doc, List<Piece> pieces, List<String> ids) {
        for (Piece p : pieces) {
            if (p instanceof Piece.SegmentRef s) {
                ids.add(s.segmentId());
            } else if (p instanceof Piece.GroupRef g) {
                doc.groups().get(g.groupId()).items().forEach(i -> collectSegments(doc, i.pieces(), ids));
            }
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize prompt data", e);
        }
    }
}
