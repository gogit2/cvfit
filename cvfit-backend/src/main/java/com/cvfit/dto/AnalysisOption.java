package com.cvfit.dto;

import com.cvfit.options.AnalysisOptionId;

/** An analysis option as shown to users (GET /api/v1/options, data-model.md). */
public record AnalysisOption(
        AnalysisOptionId id,
        String name,
        String description,
        AnalysisOptionId.Kind kind,
        String recipient,
        boolean requiresTrainingConsent,
        boolean requiresApiKey,
        boolean available,
        String unavailableReason,
        boolean isDefault) {
}
