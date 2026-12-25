package com.cvfit.jobs;

import com.cvfit.client.AiClientRegistry;
import com.cvfit.client.AiPrompt;
import com.cvfit.client.PromptLoader;
import com.cvfit.client.StructuredAiCaller;
import com.cvfit.config.JobSearchProperties;
import com.cvfit.dto.jobs.AgentStep;
import com.cvfit.dto.jobs.JobStepRequest;
import com.cvfit.dto.jobs.JobStepResult;
import com.cvfit.dto.jobs.JobStepResult.Judgement;
import com.cvfit.dto.jobs.ai.JobStepOutput;
import com.cvfit.error.CvfitException;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.privacy.ContactRedactor;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * One turn of the job search loop (research 005 R6): judge a batch, then choose the next step. The AI
 * only proposes; code checks quotes and steps. Nothing is stored; only counts and durations are logged.
 */
@Service
public class JobStepService {

    private static final Logger log = LoggerFactory.getLogger(JobStepService.class);

    private final ContactRedactor redactor;
    private final PromptLoader prompts;
    private final StructuredAiCaller ai;
    private final AiClientRegistry registry;
    private final JudgementVerifier verifier;
    private final StepValidator steps;
    private final JobBoardCatalog boards;
    private final JobSearchProperties properties;
    private final ObjectMapper objectMapper;

    public JobStepService(ContactRedactor redactor, PromptLoader prompts, StructuredAiCaller ai,
                          AiClientRegistry registry, JudgementVerifier verifier, StepValidator steps,
                          JobBoardCatalog boards, JobSearchProperties properties, ObjectMapper objectMapper) {
        this.redactor = redactor;
        this.prompts = prompts;
        this.ai = ai;
        this.registry = registry;
        this.verifier = verifier;
        this.steps = steps;
        this.boards = boards;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public JobStepResult step(AnalysisOptionId option, JobStepRequest request) {
        boards.require(request.board());
        if (request.items().isEmpty()) {
            return new JobStepResult(List.of(), steps.choose(null, request));
        }
        long start = System.nanoTime();
        // Short ids keep page-controlled ids out of the prompt.
        List<Map<String, Object>> aiItems = new ArrayList<>();
        Map<String, JobStepRequest.Item> byShortId = new LinkedHashMap<>();
        Map<String, String> seenText = new HashMap<>();
        for (JobStepRequest.Item item : request.items()) {
            String shortId = "I" + (byShortId.size() + 1);
            byShortId.put(shortId, item);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", shortId);
            m.put("type", item.type().name());
            m.put("title", redactor.redact(item.title()));
            m.put("company", redactor.redact(item.company()));
            m.put("place", redactor.redact(item.place()));
            m.put("date", item.date());
            m.put("text", redactor.redact(item.text()));
            aiItems.add(m);
            seenText.put(shortId, Stream.of("title", "company", "place", "date", "text").map(m::get)
                    .filter(Objects::nonNull).map(Object::toString).collect(Collectors.joining("\n")));
        }
        try {
            Map<String, String> vars = Map.of(
                    "board", request.board().name(),
                    "profileJson", redactor.redact(toJson(request.profile())),
                    "location", request.location() == null || request.location().isBlank()
                            ? "not given" : redactor.redact(request.location()),
                    "searchTermsJson", redactor.redact(toJson(request.searchTerms())),
                    "sessionJson", toJson(request.session()),
                    "itemsJson", toJson(aiItems));
            AiPrompt prompt = prompts.build("job-step-v1", vars, 0.0, 3000)
                    .withTimeout(properties.aiTimeoutSeconds()).withModel(properties.model());
            JobStepOutput out = ai.call(registry.forOption(option), prompt, JobStepOutput.class, x -> null);

            Map<String, JobStepOutput.ItemJudgement> byId = new HashMap<>();
            out.judgements().forEach(j -> byId.putIfAbsent(j.id(), j));
            List<Judgement> judgements = new ArrayList<>();
            byShortId.forEach((shortId, item) ->
                    judgements.add(verifier.verify(item.id(), seenText.get(shortId), byId.get(shortId))));

            AgentStep next = steps.choose(withRealId(out.nextStep(), byShortId), request);
            log.info("Job step done: option={} board={} items={} labels={} proposed={} next={} durationMs={}", option,
                    request.board(), judgements.size(),
                    judgements.stream().collect(Collectors.groupingBy(Judgement::label, Collectors.counting())),
                    out.nextStep().type(), next.type(), (System.nanoTime() - start) / 1_000_000);
            return new JobStepResult(List.copyOf(judgements), next);
        } catch (CvfitException e) {
            throw e.withOption(option.name());
        }
    }

    private static AgentStep withRealId(AgentStep step, Map<String, JobStepRequest.Item> byShortId) {
        if (step.type() != AgentStep.Type.OPEN_JOB) {
            return step;
        }
        JobStepRequest.Item item = step.itemId() == null ? null : byShortId.get(step.itemId());
        return AgentStep.open(item == null ? null : item.id());
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize prompt data");
        }
    }
}
