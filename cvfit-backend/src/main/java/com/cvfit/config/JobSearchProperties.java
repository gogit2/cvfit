package com.cvfit.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Job search settings (spec 005, research R4, R8). */
@ConfigurationProperties("cvfit.jobs")
public record JobSearchProperties(
        @DefaultValue("claude-haiku-5-5") String model,
        @DefaultValue("30") int aiTimeoutSeconds,
        @DefaultValue({"wuzzuf", "indeed", "naukrigulf", "bayt", "linkedin", "facebook"}) List<String> boards,
        @DefaultValue({"wuzzuf", "indeed", "naukrigulf", "bayt", "facebook"}) List<String> autoBoards) {
}
