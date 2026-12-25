package com.cvfit.controller;

import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.Parameter;
import com.cvfit.client.UserApiKey;
import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.IntroOptions;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.service.AnalysisService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1")
public class AnalysisController {

    public static final long MAX_FILE_BYTES = 5L * 1024 * 1024;

    private final AnalysisService analysisService;
    private final com.cvfit.options.OptionCatalog options;

    public AnalysisController(AnalysisService analysisService, com.cvfit.options.OptionCatalog options) {
        this.analysisService = analysisService;
        this.options = options;
    }

    @Operation(operationId = "createAnalysis",
            summary = "Analyze a CV against a job description and generate a default intro paragraph")
    @ApiResponse(responseCode = "200", description = "Analysis completed")
    @ApiResponse(responseCode = "400", description = "Invalid input",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "413", description = "File too large",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "415", description = "Unsupported format",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "Unreadable or empty CV",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Too many requests",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "502", description = "AI produced invalid output",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "AI unavailable",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @Parameter(name = UserApiKey.HEADER, in = ParameterIn.HEADER, description = UserApiKey.DOC)
    @PostMapping(value = "/analyses", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public AnalysisResult createAnalysis(
            @RequestPart(value = "cvFile", required = false) MultipartFile cvFile,
            @RequestParam(value = "jobDescription", required = false) String jobDescription,
            @RequestParam(value = "consent", required = false) String consent,
            @RequestPart(value = "introOptions", required = false) @Valid IntroOptions introOptions,
            @RequestParam(value = "option", required = false) String option,
            @RequestParam(value = "trainingConsent", required = false) String trainingConsent)
            throws IOException {
        com.cvfit.options.AnalysisOptionId optionId =
                options.resolve(option, com.cvfit.options.AnalysisOptionId.Kind.SERVER);
        if (!isTrue(consent)) {
            throw new CvfitException(ErrorCode.CONSENT_REQUIRED);
        }
        options.checkTrainingConsent(optionId, isTrue(trainingConsent));
        if (cvFile == null || cvFile.isEmpty()) {
            throw new CvfitException(ErrorCode.CV_FILE_MISSING);
        }
        // App-level size check: MockMvc and some proxies bypass the container's multipart limit.
        if (cvFile.getSize() > MAX_FILE_BYTES) {
            throw new CvfitException(ErrorCode.FILE_TOO_LARGE);
        }
        return analysisService.analyze(optionId, cvFile.getBytes(), jobDescription, introOptions);
    }

    static boolean isTrue(String value) {
        return value != null && "true".equalsIgnoreCase(value.strip());
    }
}
