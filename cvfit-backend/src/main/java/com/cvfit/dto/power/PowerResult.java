package com.cvfit.dto.power;

import com.cvfit.dto.AssessmentStatus;
import com.cvfit.dto.Priority;
import com.cvfit.dto.RequirementCategory;
import java.util.List;

/** Result of Power my CV (contracts/openapi-delta.yaml). The browser builds the file from it. */
public record PowerResult(
        String option,
        DocumentModel document,
        List<RequirementCoverage> requirements,
        List<Change> changes,
        List<PowerGap> gaps,
        PowerSummary summary,
        List<String> notes) {

    public record DocumentModel(List<PieceView> pieces, List<SegmentView> segments, List<GroupView> groups) {
    }

    /** Exactly one of text / segmentId / groupId is set, matching kind. */
    public record PieceView(Kind kind, String text, String segmentId, String groupId) {
        public enum Kind { FIXED, SEGMENT, GROUP }
    }

    public record SegmentView(String id, String original, boolean locked) {
    }

    public record GroupView(String id, List<GroupItemView> items, List<String> separators) {
    }

    public record GroupItemView(String id, List<PieceView> pieces) {
    }

    public enum ChangeType { REWORD, SURFACE, SHORTEN, REORDER }

    public record Change(String id, ChangeType type, String segmentId, String groupId, String before, String after,
                         List<String> order, List<String> requirementIds, List<String> evidence, String reason) {
    }

    public record RequirementCoverage(String id, String text, RequirementCategory category, Priority priority,
                                      AssessmentStatus before, AssessmentStatus after) {
    }

    public record PowerGap(String requirementId, String requirementText, String suggestion) {
    }

    public record PowerSummary(int totalRequirements, int addressedBefore, int addressedAfter, int changes,
                               int droppedChanges) {
    }
}
