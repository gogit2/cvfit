package com.cvfit.jobs;

import com.cvfit.dto.jobs.FitLabel;
import com.cvfit.dto.jobs.JobStepResult.Judgement;
import com.cvfit.dto.jobs.ai.JobStepOutput.ItemJudgement;
import com.cvfit.scoring.EvidenceVerifier;
import com.cvfit.scoring.TextNormalizer;
import org.springframework.stereotype.Component;

/** Checks one AI judgement against the item's own text (FR-017 to FR-020). */
@Component
public class JudgementVerifier {

    static final String UNVERIFIED = "CVFit couldn't confirm this from the text. Open the job to check.";
    static final String NOT_CHECKED = "This item wasn't checked.";

    private final EvidenceVerifier evidence;

    public JudgementVerifier(EvidenceVerifier evidence) {
        this.evidence = evidence;
    }

    /** @param itemText everything the AI saw about the item; {@code ai} is null when it skipped the item */
    public Judgement verify(String itemId, String itemText, ItemJudgement ai) {
        if (ai == null || ai.label() == FitLabel.NOT_CHECKED) {
            return new Judgement(itemId, FitLabel.NOT_CHECKED, NOT_CHECKED, null, false);
        }
        boolean verified = evidence.isVerified(ai.quote(), TextNormalizer.normalize(itemText));
        String quote = verified ? ai.quote() : null;
        if (!ai.jobOpening()) {
            return new Judgement(itemId, FitLabel.NO_FIT, ai.reason(), quote, verified);
        }
        if (ai.label() == FitLabel.STRONG_FIT && !verified) {
            // The reason may rest on the made-up quote, so it is not shown either.
            return new Judgement(itemId, FitLabel.MAYBE, UNVERIFIED, null, false);
        }
        return new Judgement(itemId, ai.label(), ai.reason(), quote, verified);
    }
}
