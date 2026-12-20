package com.cvfit.power;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.JobRequirement;
import com.cvfit.dto.power.PowerResult;
import com.cvfit.dto.power.PowerResult.Change;
import com.cvfit.dto.power.PowerResult.PieceView;
import com.cvfit.power.guard.ChangeVerifier;
import com.cvfit.power.tex.Piece;
import com.cvfit.power.tex.TexDocument;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;

/** Builds the API result: document model, coverage (data-model rule), gaps, summary, notes. */
@Component
public class PowerResultAssembler {

    public static final String GENERIC_GAP_SUGGESTION =
            "If you have experience with this, state it explicitly in your CV.";
    public static final String NO_CHANGES_NOTE = "No safe improvements were found.";

    public PowerResult assemble(String option, TexDocument doc, List<JobRequirement> requirements,
                                ChangeVerifier.Verified verified) {
        Map<String, AssessmentStatus> before = verified.coverageBefore();
        List<PowerResult.RequirementCoverage> coverage = new ArrayList<>();
        List<PowerResult.PowerGap> gaps = new ArrayList<>();
        int addressedBefore = 0;
        int addressedAfter = 0;
        for (JobRequirement r : requirements) {
            AssessmentStatus b = before.getOrDefault(r.id(), AssessmentStatus.GAP);
            AssessmentStatus a = after(b, isTargeted(r.id(), verified.changes()));
            coverage.add(new PowerResult.RequirementCoverage(r.id(), r.text(), r.category(), r.priority(), b, a));
            addressedBefore += b == AssessmentStatus.GAP ? 0 : 1;
            addressedAfter += a == AssessmentStatus.GAP ? 0 : 1;
            String suggestion = verified.gapSuggestions().get(r.id());
            if (b == AssessmentStatus.GAP || (b == AssessmentStatus.PARTIAL && suggestion != null)) {
                gaps.add(new PowerResult.PowerGap(r.id(), r.text(),
                        suggestion == null ? GENERIC_GAP_SUGGESTION : suggestion));
            }
        }
        List<String> notes = new ArrayList<>(doc.notes());
        if (verified.changes().isEmpty()) {
            notes.add(NO_CHANGES_NOTE);
        }
        PowerResult.PowerSummary summary = new PowerResult.PowerSummary(requirements.size(), addressedBefore,
                addressedAfter, verified.changes().size(), verified.droppedChanges());
        return new PowerResult(option, documentModel(doc), coverage, verified.changes(), gaps, summary, notes);
    }

    /** Coverage rule (data-model.md): a kept change lifts GAP → PARTIAL and PARTIAL → MET. */
    public static AssessmentStatus after(AssessmentStatus before, boolean targeted) {
        if (!targeted || before == AssessmentStatus.MET) {
            return before;
        }
        return before == AssessmentStatus.GAP ? AssessmentStatus.PARTIAL : AssessmentStatus.MET;
    }

    private static boolean isTargeted(String requirementId, List<Change> changes) {
        return changes.stream().anyMatch(c -> c.requirementIds().contains(requirementId));
    }

    static PowerResult.DocumentModel documentModel(TexDocument doc) {
        List<PowerResult.SegmentView> segments = doc.segments().values().stream()
                .map(s -> new PowerResult.SegmentView(s.id(), s.original(), s.locked())).toList();
        List<PowerResult.GroupView> groups = doc.groups().values().stream()
                .map(g -> new PowerResult.GroupView(g.id(), g.items().stream()
                        .map(i -> new PowerResult.GroupItemView(i.id(), views(i.pieces()))).toList(),
                        g.separators()))
                .toList();
        return new PowerResult.DocumentModel(views(doc.pieces()), segments, groups);
    }

    private static List<PieceView> views(List<Piece> pieces) {
        return pieces.stream().map(p -> switch (p) {
            case Piece.Fixed f -> new PieceView(PieceView.Kind.FIXED, f.text(), null, null);
            case Piece.SegmentRef s -> new PieceView(PieceView.Kind.SEGMENT, null, s.segmentId(), null);
            case Piece.GroupRef g -> new PieceView(PieceView.Kind.GROUP, null, null, g.groupId());
        }).toList();
    }

    /** Server-side twin of the browser assembler: the file with the given changes applied. */
    public static String apply(TexDocument doc, List<Change> changes) {
        Map<String, String> text = new java.util.HashMap<>();
        Map<String, List<String>> order = new java.util.HashMap<>();
        Set<String> seen = new HashSet<>();
        for (Change c : changes) {
            if (c.segmentId() != null && seen.add(c.segmentId())) {
                text.put(c.segmentId(), c.after());
            } else if (c.groupId() != null) {
                order.put(c.groupId(), c.order());
            }
        }
        return doc.assemble(text, order);
    }
}
