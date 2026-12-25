package com.cvfit.jobs;

import com.cvfit.dto.jobs.AgentStep;
import com.cvfit.dto.jobs.AgentStep.Type;
import com.cvfit.dto.jobs.JobStepRequest;
import com.cvfit.dto.jobs.JobStepRequest.Session;
import org.springframework.stereotype.Component;

/** Lets only allowed, useful steps through (FR-011 to FR-015); anything else becomes the default step. */
@Component
public class StepValidator {

    public static final int MAX_STEPS = 60;
    public static final int MAX_PAGES = 15;

    /** @param proposed the AI's step with real item ids, or null when no AI was asked */
    public AgentStep choose(AgentStep proposed, JobStepRequest request) {
        Session s = request.session();
        if (s.steps() >= MAX_STEPS) {
            return AgentStep.of(Type.STOP);
        }
        AgentStep fallback = fallback(request);
        if (proposed == null) {
            return fallback;
        }
        return switch (proposed.type()) {
            case SCROLL -> s.atEnd() ? fallback : AgentStep.of(Type.SCROLL);
            case NEXT_PAGE -> canTurnPage(s) ? AgentStep.of(Type.NEXT_PAGE) : fallback;
            case SEARCH -> isUnused(proposed.termIndex(), request) ? AgentStep.search(proposed.termIndex()) : fallback;
            case OPEN_JOB -> request.items().stream().anyMatch(i -> i.id().equals(proposed.itemId())
                    && i.type() == JobStepRequest.ItemType.AD) ? AgentStep.open(proposed.itemId()) : fallback;
            // Stopping early is only useful once every approved search was tried.
            case STOP -> nextTerm(request) < 0 ? AgentStep.of(Type.STOP) : AgentStep.search(nextTerm(request));
        };
    }

    private static AgentStep fallback(JobStepRequest request) {
        Session s = request.session();
        if (!s.atEnd()) {
            return AgentStep.of(Type.SCROLL);
        }
        if (canTurnPage(s)) {
            return AgentStep.of(Type.NEXT_PAGE);
        }
        int term = nextTerm(request);
        return term < 0 ? AgentStep.of(Type.STOP) : AgentStep.search(term);
    }

    private static boolean canTurnPage(Session s) {
        return s.hasNextPage() && s.pages() < MAX_PAGES;
    }

    private static boolean isUnused(Integer index, JobStepRequest request) {
        return index != null && index >= 0 && index < request.searchTerms().size()
                && !request.session().usedTermIndexes().contains(index);
    }

    private static int nextTerm(JobStepRequest request) {
        for (int i = 0; i < request.searchTerms().size(); i++) {
            if (!request.session().usedTermIndexes().contains(i)) {
                return i;
            }
        }
        return -1;
    }
}
