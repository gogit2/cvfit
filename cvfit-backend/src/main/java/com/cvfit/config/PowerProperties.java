package com.cvfit.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Power my CV settings (spec 004, research R10). */
@ConfigurationProperties("cvfit.power")
public record PowerProperties(
        @DefaultValue("90") int aiTimeoutSeconds,
        @DefaultValue("150") int maxSegments) {
}
