package com.cvfit.jobs;

import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.Parameter;
import com.cvfit.client.UserApiKey;
import com.cvfit.dto.jobs.JobStepRequest;
import com.cvfit.dto.jobs.JobStepResult;
import com.cvfit.dto.jobs.SearchPlan;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.error.ProblemFactory;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.options.OptionCatalog;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Job search endpoints (specs/005-job-search/contracts/openapi-delta.yaml). */
@RestController
@RequestMapping("/api/v1")
public class JobSearchController {

    static final long MAX_FILE_BYTES = 5L * 1024 * 1024;
    /** The loop needs many fast answers: no manual options and no local model (FR-030). */
    static final Set<AnalysisOptionId> OPTIONS = Set.of(AnalysisOptionId.CLAUDE, AnalysisOptionId.GEMINI,
            AnalysisOptionId.GROQ);

    private final SearchPlanService plans;
    private final JobStepService steps;
    private final OptionCatalog options;
    private final JobBoardCatalog boards;

    public JobSearchController(SearchPlanService plans, JobStepService steps, OptionCatalog options,
                               JobBoardCatalog boards) {
        this.plans = plans;
        this.steps = steps;
        this.options = options;
        this.boards = boards;
    }

    @Operation(operationId = "listJobBoards", summary = "Job boards this server offers, for a search without a CV")
    @ApiResponse(responseCode = "200", description = "Offered boards")
    @GetMapping(value = "/job-boards", produces = MediaType.APPLICATION_JSON_VALUE)
    public List<SearchPlan.BoardInfo> listBoards() {
        return boards.infos();
    }

    @Operation(operationId = "createJobSearchPlan", summary = "Suggest search words from a CV")
    @ApiResponse(responseCode = "200", description = "Suggested plan and offered boards")
    @ApiResponse(responseCode = "400", description = "Invalid input", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "413", description = "File too large", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "415", description = "Unsupported format", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "422", description = "Unreadable or empty CV", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Too many requests", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "502", description = "AI produced invalid output", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "AI unavailable", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @Parameter(name = UserApiKey.HEADER, in = ParameterIn.HEADER, description = UserApiKey.DOC)
    @PostMapping(value = "/job-search-plans", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public SearchPlan createPlan(
            @RequestPart(value = "cvFile", required = false) MultipartFile cvFile,
            @RequestParam(value = "consent", required = false) String consent,
            @RequestParam(value = "option", required = false) String option,
            @RequestParam(value = "trainingConsent", required = false) String trainingConsent) throws IOException {
        AnalysisOptionId optionId = check(option, isTrue(consent), isTrue(trainingConsent));
        if (cvFile == null || cvFile.isEmpty()) {
            throw new CvfitException(ErrorCode.CV_FILE_MISSING);
        }
        if (cvFile.getSize() > MAX_FILE_BYTES) {
            throw new CvfitException(ErrorCode.FILE_TOO_LARGE);
        }
        return plans.plan(optionId, cvFile.getBytes());
    }

    @Operation(operationId = "createJobSearchStep", summary = "Judge a batch of items and choose the next allowed step")
    @ApiResponse(responseCode = "200", description = "Checked judgements and next step")
    @ApiResponse(responseCode = "400", description = "Invalid input", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "429", description = "Too many requests", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "502", description = "AI produced invalid output", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "503", description = "AI unavailable", content = @Content(
            mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @Parameter(name = UserApiKey.HEADER, in = ParameterIn.HEADER, description = UserApiKey.DOC)
    @PostMapping(value = "/job-search-steps", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public JobStepResult createStep(@Valid @RequestBody JobStepRequest request) {
        AnalysisOptionId optionId = check(request.option(), Boolean.TRUE.equals(request.consent()),
                Boolean.TRUE.equals(request.trainingConsent()));
        return steps.step(optionId, request);
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    ResponseEntity<ProblemDetail> invalidBody(Exception ex) {
        return ResponseEntity.badRequest().contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(ProblemFactory.of(ErrorCode.INVALID_JOB_SEARCH_REQUEST, null));
    }

    private AnalysisOptionId check(String option, boolean consent, boolean trainingConsent) {
        AnalysisOptionId id = option == null || option.isBlank()
                ? options.enabled().stream().filter(OPTIONS::contains).findFirst()
                        .orElseThrow(() -> new CvfitException(ErrorCode.OPTION_NOT_ENABLED))
                : options.resolve(option, AnalysisOptionId.Kind.SERVER);
        if (!OPTIONS.contains(id)) {
            throw new CvfitException(ErrorCode.OPTION_NOT_ENABLED);
        }
        if (!consent) {
            throw new CvfitException(ErrorCode.CONSENT_REQUIRED);
        }
        options.checkTrainingConsent(id, trainingConsent);
        return id;
    }

    private static boolean isTrue(String value) {
        return value != null && "true".equalsIgnoreCase(value.strip());
    }
}
