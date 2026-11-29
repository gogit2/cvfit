package com.cvfit.dto;

/** A requirement met or partially met, with verified CV evidence (FR-008, FR-009). */
public record MatchedRequirement(String requirementId, String requirement, Priority priority,
                                 AssessmentStatus status, String cvEvidence) {
}
