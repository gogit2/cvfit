package com.cvfit.power;

import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.Parameter;
import com.cvfit.client.UserApiKey;
import com.cvfit.dto.power.PowerManualPrompt;
import com.cvfit.dto.power.PowerManualResultRequest;
import com.cvfit.dto.power.PowerResult;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.options.OptionCatalog;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Power my CV endpoints (specs/004-power-my-cv/contracts/openapi-delta.yaml). */
@RestController
@RequestMapping("/api/v1")
public class PowerController {

    public static final long MAX_FILE_BYTES = 5L * 1024 * 1024;

    private final PowerService power;
    private final PowerManualService manual;
    private final OptionCatalog options;

    public PowerController(PowerService power, PowerManualService manual, OptionCatalog options) {
        this.power = power;
        this.manual = manual;
        this.options = options;
    }

    @Operation(operationId = "createPowerCv", summary = "Tailor a LaTeX CV to a job with a server-side AI option")
    @ApiResponse(responseCode = "200", description = "Tailoring done (may contain 0 changes)")
    @ApiResponse(responseCode = "400", description = "Invalid input", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "413", description = "File too large", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "415", description = "Not a LaTeX file", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "No CV content or not safe to edit", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Too many requests", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "502", description = "AI produced invalid output", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "AI unavailable", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @Parameter(name = UserApiKey.HEADER, in = ParameterIn.HEADER, description = UserApiKey.DOC)
    @PostMapping(value = "/power-cvs", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public PowerResult createPowerCv(
            @RequestPart(value = "texFile", required = false) MultipartFile texFile,
            @RequestParam(value = "jobDescription", required = false) String jobDescription,
            @RequestParam(value = "consent", required = false) String consent,
            @RequestParam(value = "option", required = false) String option,
            @RequestParam(value = "trainingConsent", required = false) String trainingConsent) throws IOException {
        AnalysisOptionId optionId = options.resolve(option, AnalysisOptionId.Kind.SERVER);
        if (!isTrue(consent)) {
            throw new CvfitException(ErrorCode.CONSENT_REQUIRED);
        }
        options.checkTrainingConsent(optionId, isTrue(trainingConsent));
        if (texFile == null || texFile.isEmpty()) {
            throw new CvfitException(ErrorCode.CV_FILE_MISSING);
        }
        // App-level size check: MockMvc and some proxies bypass the container's multipart limit.
        if (texFile.getSize() > MAX_FILE_BYTES) {
            throw new CvfitException(ErrorCode.FILE_TOO_LARGE);
        }
        return power.tailor(optionId, texFile.getBytes(), jobDescription);
    }

    @Operation(operationId = "createPowerManualPrompt",
            summary = "Build the copy-paste prompt to tailor a LaTeX CV with your own AI")
    @PostMapping(value = "/power-manual-prompts", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public PowerManualPrompt createPowerManualPrompt(
            @RequestPart(value = "texFile", required = false) MultipartFile texFile,
            @RequestParam(value = "jobDescription", required = false) String jobDescription,
            @RequestParam(value = "consent", required = false) String consent,
            @RequestParam(value = "option", required = false) String option) throws IOException {
        options.resolve(option, AnalysisOptionId.Kind.MANUAL);
        if (!isTrue(consent)) {
            throw new CvfitException(ErrorCode.CONSENT_REQUIRED);
        }
        if (texFile == null || texFile.isEmpty()) {
            throw new CvfitException(ErrorCode.CV_FILE_MISSING);
        }
        if (texFile.getSize() > MAX_FILE_BYTES) {
            throw new CvfitException(ErrorCode.FILE_TOO_LARGE);
        }
        return manual.buildPrompt(texFile.getBytes(), jobDescription);
    }

    @Operation(operationId = "createPowerManualResult",
            summary = "Validate the pasted AI answer and return the tailoring result")
    @PostMapping(value = "/power-manual-results", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public PowerResult createPowerManualResult(@RequestBody PowerManualResultRequest request) {
        AnalysisOptionId option = options.resolve(request.option(), AnalysisOptionId.Kind.MANUAL);
        return manual.result(option, request);
    }

    static boolean isTrue(String value) {
        return value != null && "true".equalsIgnoreCase(value.strip());
    }
}
