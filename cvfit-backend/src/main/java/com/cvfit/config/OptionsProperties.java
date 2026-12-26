package com.cvfit.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Which analysis options are offered (config keys: claude, local, gemini, groq, manual, open-in-claude). */
@ConfigurationProperties("cvfit.options")
public record OptionsProperties(
        @DefaultValue({"claude", "manual", "open-in-claude"}) List<String> enabled,
        String defaultOption) {
}
