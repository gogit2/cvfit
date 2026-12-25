package com.cvfit.jobs;

import com.cvfit.config.JobSearchProperties;
import com.cvfit.dto.jobs.JobBoard;
import com.cvfit.dto.jobs.SearchPlan;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;

/** Boards the operator offers, and which of them may be browsed automatically (FR-031, research R8). */
@Component
public class JobBoardCatalog {

    private final Set<JobBoard> enabled;
    private final Set<JobBoard> automatic;

    public JobBoardCatalog(JobSearchProperties properties) {
        this.enabled = parse(properties.boards());
        this.automatic = parse(properties.autoBoards());
    }

    public List<SearchPlan.BoardInfo> infos() {
        return enabled.stream()
                .map(b -> new SearchPlan.BoardInfo(b, b.supportsAds(), b.supportsPosts(), automatic.contains(b)))
                .toList();
    }

    public void require(JobBoard board) {
        if (!enabled.contains(board)) {
            throw new CvfitException(ErrorCode.JOB_SEARCH_BOARD_DISABLED);
        }
    }

    private static Set<JobBoard> parse(List<String> keys) {
        Set<JobBoard> out = EnumSet.noneOf(JobBoard.class);
        if (keys != null) {
            keys.forEach(k -> Arrays.stream(JobBoard.values())
                    .filter(b -> b.configKey().equalsIgnoreCase(k.strip())).forEach(out::add));
        }
        return out;
    }
}
