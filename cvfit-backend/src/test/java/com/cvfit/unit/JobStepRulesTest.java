package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.config.JobSearchProperties;
import com.cvfit.dto.jobs.AgentStep;
import com.cvfit.dto.jobs.AgentStep.Type;
import com.cvfit.dto.jobs.FitLabel;
import com.cvfit.dto.jobs.JobBoard;
import com.cvfit.dto.jobs.JobSeekerProfile;
import com.cvfit.dto.jobs.JobStepRequest;
import com.cvfit.dto.jobs.JobStepResult.Judgement;
import com.cvfit.dto.jobs.SearchPlan;
import com.cvfit.dto.jobs.ai.JobStepOutput.ItemJudgement;
import com.cvfit.jobs.JobBoardCatalog;
import com.cvfit.jobs.JudgementVerifier;
import com.cvfit.jobs.StepValidator;
import com.cvfit.scoring.EvidenceVerifier;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Code-side rules of the job search loop: what the AI proposes is never trusted (spec 005). */
class JobStepRulesTest {

    private final StepValidator steps = new StepValidator();
    private final JudgementVerifier verifier = new JudgementVerifier(new EvidenceVerifier());

    private static JobStepRequest request(int done, int pages, List<Integer> used, boolean atEnd, boolean next) {
        return new JobStepRequest(true, null, null, JobBoard.WUZZUF,
                new JobSeekerProfile(null, null, List.of(), List.of(), List.of()), List.of("java developer", "backend"),
                null, List.of(new JobStepRequest.Item("ad", JobStepRequest.ItemType.AD, null, null, null, null, "x"),
                        new JobStepRequest.Item("post", JobStepRequest.ItemType.POST, null, null, null, null, "x")),
                new JobStepRequest.Session(done, pages, used, atEnd, next, 0));
    }

    @Test
    void validStepsPass() {
        JobStepRequest r = request(1, 1, List.of(0), false, true);
        assertThat(steps.choose(AgentStep.of(Type.SCROLL), r).type()).isEqualTo(Type.SCROLL);
        assertThat(steps.choose(AgentStep.of(Type.NEXT_PAGE), r).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.search(1), r)).isEqualTo(AgentStep.search(1));
        assertThat(steps.choose(AgentStep.open("ad"), r)).isEqualTo(AgentStep.open("ad"));
    }

    @Test
    void impossibleStepsBecomeTheDefault() {
        JobStepRequest atEnd = request(1, 1, List.of(0), true, true);
        assertThat(steps.choose(AgentStep.of(Type.SCROLL), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.search(0), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.search(9), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.search(-1), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.open("unknown"), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.open("post"), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(AgentStep.open(null), atEnd).type()).isEqualTo(Type.NEXT_PAGE);
        assertThat(steps.choose(null, request(1, 15, List.of(0), true, true))).isEqualTo(AgentStep.search(1));
        assertThat(steps.choose(null, request(1, 1, List.of(0, 1), true, false)).type()).isEqualTo(Type.STOP);
    }

    @Test
    void stopsAtTheStepLimitAndNotBeforeAllTermsAreUsed() {
        assertThat(steps.choose(AgentStep.of(Type.SCROLL), request(60, 1, List.of(), false, true)).type())
                .isEqualTo(Type.STOP);
        assertThat(steps.choose(AgentStep.of(Type.STOP), request(1, 1, List.of(0), true, false)))
                .isEqualTo(AgentStep.search(1));
        assertThat(steps.choose(AgentStep.of(Type.STOP), request(1, 1, List.of(0, 1), false, true)).type())
                .isEqualTo(Type.STOP);
    }

    private Judgement judge(boolean opening, FitLabel label, String quote) {
        return verifier.verify("ad", "Java Developer\nSpring Boot, 2-4 years",
                new ItemJudgement("I1", opening, label, "reason", quote));
    }

    @Test
    void quotesAreChecked() {
        assertThat(judge(true, FitLabel.STRONG_FIT, "Spring Boot, 2-4 years"))
                .isEqualTo(new Judgement("ad", FitLabel.STRONG_FIT, "reason", "Spring Boot, 2-4 years", true));
        Judgement fake = judge(true, FitLabel.STRONG_FIT, "Kafka expert");
        assertThat(fake.label()).isEqualTo(FitLabel.MAYBE);
        assertThat(fake.quote()).isNull();
        assertThat(fake.reason()).doesNotContain("reason");
        assertThat(judge(true, FitLabel.STRONG_FIT, null).label()).isEqualTo(FitLabel.MAYBE);
        assertThat(judge(true, FitLabel.NO_FIT, "Kafka expert").quote()).isNull();
    }

    @Test
    void nonOpeningsAndSkippedItems() {
        assertThat(judge(false, FitLabel.STRONG_FIT, "Java Developer").label()).isEqualTo(FitLabel.NO_FIT);
        assertThat(verifier.verify("ad", "x", null).label()).isEqualTo(FitLabel.NOT_CHECKED);
        assertThat(judge(true, FitLabel.NOT_CHECKED, "Java").label()).isEqualTo(FitLabel.NOT_CHECKED);
    }

    @Test
    void boardSettingsIgnoreUnknownNames() {
        List<SearchPlan.BoardInfo> infos = new JobBoardCatalog(new JobSearchProperties("m", 30,
                List.of("Wuzzuf", "facebook", "nope"), List.of("wuzzuf"))).infos();
        assertThat(infos).containsExactly(new SearchPlan.BoardInfo(JobBoard.WUZZUF, true, false, true),
                new SearchPlan.BoardInfo(JobBoard.FACEBOOK, false, true, false));
    }
}
