package com.cvfit.controller;

import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.Parameter;
import com.cvfit.client.UserApiKey;
import com.cvfit.dto.IntroParagraph;
import com.cvfit.dto.IntroRequest;
import com.cvfit.service.IntroService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class IntroController {

    private final IntroService introService;
    private final com.cvfit.options.OptionCatalog options;

    public IntroController(IntroService introService, com.cvfit.options.OptionCatalog options) {
        this.introService = introService;
        this.options = options;
    }

    @Operation(operationId = "createIntro",
            summary = "Regenerate the intro paragraph from previously returned profiles")
    @ApiResponse(responseCode = "200", description = "New intro paragraph")
    @ApiResponse(responseCode = "400", description = "Invalid request",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Too many requests",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "502", description = "AI produced invalid output",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "AI unavailable",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @Parameter(name = UserApiKey.HEADER, in = ParameterIn.HEADER, description = UserApiKey.DOC)
    @PostMapping(value = "/intros", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public IntroParagraph createIntro(@Valid @RequestBody IntroRequest request) {
        com.cvfit.options.AnalysisOptionId optionId =
                options.resolve(request.option(), com.cvfit.options.AnalysisOptionId.Kind.SERVER);
        options.checkTrainingConsent(optionId, Boolean.TRUE.equals(request.trainingConsent()));
        return introService.regenerate(optionId, request);
    }
}
