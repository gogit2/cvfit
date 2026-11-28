package com.cvfit.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI cvfitOpenApi() {
        return new OpenAPI().info(new Info()
                .title("CVFit API")
                .version("1.0.0")
                .description("Stateless API for CV-to-job matching and recruiter intro generation. "
                        + "Nothing is stored; CV and job description content is never logged."));
    }
}
