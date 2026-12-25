package com.cvfit.dto.jobs;

import java.util.List;

/** Suggested search words, the profile used for judging, and the boards this server offers. */
public record SearchPlan(JobSeekerProfile profile, List<String> searchTerms, List<BoardInfo> boards) {

    /** {@code automatic} false means assisted mode: the user searches and scrolls. */
    public record BoardInfo(JobBoard board, boolean supportsAds, boolean supportsPosts, boolean automatic) {
    }
}
