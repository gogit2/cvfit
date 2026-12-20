package com.cvfit.power.guard;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.power.PowerResult.Change;
import com.cvfit.dto.power.PowerResult.ChangeType;
import com.cvfit.dto.power.ai.PowerRewriteOutput;
import com.cvfit.power.tex.Group;
import com.cvfit.power.tex.Segment;
import com.cvfit.power.tex.TexDocument;
import com.cvfit.power.tex.TexEscaper;
import com.cvfit.power.tex.TexSafetyChecker;
import com.cvfit.scoring.EvidenceVerifier;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Turns untrusted AI (or pasted) rewrite output into verified, safe changes (contracts/power-answer.md):
 * anything that fails a check is dropped and counted, never repaired. Logs counts and categories only.
 */
@Component
public class ChangeVerifier {

    private static final Logger log = LoggerFactory.getLogger(ChangeVerifier.class);

    private final EvidenceVerifier evidenceVerifier;
    private final FactGuard factGuard;
    private final TexEscaper escaper;
    private final TexSafetyChecker safety;

    public ChangeVerifier(EvidenceVerifier evidenceVerifier, FactGuard factGuard, TexEscaper escaper,
                          TexSafetyChecker safety) {
        this.evidenceVerifier = evidenceVerifier;
        this.factGuard = factGuard;
        this.escaper = escaper;
        this.safety = safety;
    }

    public record Verified(List<Change> changes, int droppedChanges, Map<String, AssessmentStatus> coverageBefore,
                           Map<String, String> gapSuggestions) {
    }

    public Verified verify(TexDocument doc, CvCorpus corpus, List<JobRequirement> requirements,
                           PowerRewriteOutput output) {
        Set<String> requirementIds = new HashSet<>();
        requirements.forEach(r -> requirementIds.add(r.id()));
        List<Change> kept = new ArrayList<>();
        Map<String, Integer> dropReasons = new LinkedHashMap<>();
        Set<String> editedSegments = new HashSet<>();
        int counter = 0;

        for (PowerRewriteOutput.Edit edit : output.edits()) {
            Optional<String> reason = checkEdit(doc, corpus, requirementIds, editedSegments, edit);
            if (reason.isPresent()) {
                if (!reason.get().equals("UNCHANGED")) {
                    dropReasons.merge(reason.get(), 1, Integer::sum);
                }
                continue;
            }
            Segment segment = doc.segments().get(edit.segmentId());
            editedSegments.add(segment.id());
            kept.add(new Change("C" + (++counter), ChangeType.valueOf(edit.type().name()), segment.id(), null,
                    segment.original(), escaper.escape(edit.newText().strip()), null,
                    known(edit.requirementIds(), requirementIds), List.copyOf(edit.evidence()), edit.reason()));
        }

        Set<String> reorderedGroups = new HashSet<>();
        for (PowerRewriteOutput.Reorder reorder : output.reorders()) {
            Group group = doc.groups().get(reorder.groupId());
            List<String> itemIds = group == null ? List.of() : group.items().stream().map(Group.GroupItem::id).toList();
            String reason = group == null ? "UNKNOWN_GROUP"
                    : reorderedGroups.contains(group.id()) ? "DUPLICATE"
                    : known(reorder.requirementIds(), requirementIds).isEmpty() ? "UNKNOWN_REQUIREMENT"
                    : !isPermutation(reorder.order(), itemIds) ? "NOT_PERMUTATION"
                    : reorder.order().equals(itemIds) ? "UNCHANGED" : null;
            if (reason != null) {
                if (!reason.equals("UNCHANGED")) {
                    dropReasons.merge(reason, 1, Integer::sum);
                }
                continue;
            }
            reorderedGroups.add(group.id());
            kept.add(new Change("C" + (++counter), ChangeType.REORDER, null, group.id(), null, null,
                    List.copyOf(reorder.order()), known(reorder.requirementIds(), requirementIds), List.of(),
                    reorder.reason()));
        }

        Map<String, AssessmentStatus> before = new LinkedHashMap<>();
        for (JobRequirement r : requirements) {
            before.put(r.id(), AssessmentStatus.GAP);
        }
        for (PowerRewriteOutput.Coverage c : output.coverageBefore()) {
            if (!before.containsKey(c.requirementId()) || c.status() == AssessmentStatus.GAP) {
                continue;
            }
            boolean cited = c.segmentIds().stream().anyMatch(id -> corpus.redactedSegments().containsKey(id));
            before.put(c.requirementId(), cited ? c.status() : AssessmentStatus.GAP);
        }

        Map<String, String> suggestions = new LinkedHashMap<>();
        for (PowerRewriteOutput.GapSuggestion g : output.gaps()) {
            if (requirementIds.contains(g.requirementId())) {
                suggestions.putIfAbsent(g.requirementId(), g.suggestion().strip());
            }
        }
        int dropped = dropReasons.values().stream().mapToInt(Integer::intValue).sum();
        log.info("Power changes verified: kept={} dropped={} dropReasons={}", kept.size(), dropped, dropReasons);
        return new Verified(List.copyOf(kept), dropped, before, suggestions);
    }

    private Optional<String> checkEdit(TexDocument doc, CvCorpus corpus, Set<String> requirementIds,
                                       Set<String> editedSegments, PowerRewriteOutput.Edit edit) {
        Segment segment = doc.segments().get(edit.segmentId());
        if (segment == null || segment.isHeader()) {
            return Optional.of("UNKNOWN_SEGMENT");
        }
        if (editedSegments.contains(segment.id())) {
            return Optional.of("DUPLICATE");
        }
        if (known(edit.requirementIds(), requirementIds).isEmpty()) {
            return Optional.of("UNKNOWN_REQUIREMENT");
        }
        String newText = escaper.escape(edit.newText().strip());
        if (newText.equals(segment.original().strip())) {
            return Optional.of("UNCHANGED");
        }
        for (String quote : edit.evidence()) {
            if (!evidenceVerifier.isVerified(quote, corpus.normalizedText())) {
                return Optional.of("UNVERIFIED_EVIDENCE");
            }
        }
        Optional<FactGuard.Violation> violation = factGuard.check(segment, newText, corpus);
        if (violation.isPresent()) {
            return Optional.of(violation.get().name());
        }
        if (!safety.isSafe(newText, segment.original())) {
            return Optional.of("UNSAFE_LATEX");
        }
        return Optional.empty();
    }

    private static List<String> known(List<String> ids, Set<String> requirementIds) {
        return ids.stream().filter(requirementIds::contains).distinct().toList();
    }

    private static boolean isPermutation(List<String> order, List<String> itemIds) {
        return order.size() == itemIds.size() && new HashSet<>(order).equals(new HashSet<>(itemIds))
                && new HashSet<>(order).size() == order.size();
    }
}
