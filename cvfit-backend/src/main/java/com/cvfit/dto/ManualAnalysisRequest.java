package com.cvfit.dto;

/** Body of POST /api/v1/manual-analyses. Validated in ManualAnalysisService (specific error codes). */
public record ManualAnalysisRequest(String option, String cvText, IntroOptions introOptions, String answer) {
}
