package com.cvfit.manual;

import com.cvfit.dto.AnalysisResult;
import com.cvfit.dto.IntroOptions;
import com.cvfit.dto.IntroParagraph;
import com.cvfit.dto.ManualAnalysisRequest;
import com.cvfit.dto.ManualIntroPromptRequest;
import com.cvfit.dto.ManualIntroRequest;
import com.cvfit.dto.ManualPrompt;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AnalysisOptionId;
import com.cvfit.options.OptionCatalog;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Endpoints for the manual options (contracts/openapi-delta.yaml). */
@RestController
@RequestMapping("/api/v1")
public class ManualController {

    private static final long MAX_FILE_BYTES = 5L * 1024 * 1024;

    private final ManualService manual;
    private final OptionCatalog options;

    public ManualController(ManualService manual, OptionCatalog options) {
        this.manual = manual;
        this.options = options;
    }

    @Operation(operationId = "createManualPrompt", summary = "Build the copy-paste prompt for your own AI")
    @PostMapping(value = "/manual-prompts", consumes = MediaType.MULTIPART_FORM_DATA_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ManualPrompt createManualPrompt(
            @RequestPart(value = "cvFile", required = false) MultipartFile cvFile,
            @RequestParam(value = "jobDescription", required = false) String jobDescription,
            @RequestParam(value = "consent", required = false) String consent,
            @RequestPart(value = "introOptions", required = false) @Valid IntroOptions introOptions,
            @RequestParam(value = "option", required = false) String option) throws IOException {
        options.resolve(option, AnalysisOptionId.Kind.MANUAL);
        if (consent == null || !"true".equalsIgnoreCase(consent.strip())) {
            throw new CvfitException(ErrorCode.CONSENT_REQUIRED);
        }
        if (cvFile == null || cvFile.isEmpty()) {
            throw new CvfitException(ErrorCode.CV_FILE_MISSING);
        }
        if (cvFile.getSize() > MAX_FILE_BYTES) {
            throw new CvfitException(ErrorCode.FILE_TOO_LARGE);
        }
        return manual.buildPrompt(cvFile.getBytes(), jobDescription, introOptions);
    }

    @Operation(operationId = "createManualAnalysis", summary = "Validate the pasted AI answer and return results")
    @PostMapping(value = "/manual-analyses", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public AnalysisResult createManualAnalysis(@RequestBody ManualAnalysisRequest request) {
        AnalysisOptionId option = options.resolve(request.option(), AnalysisOptionId.Kind.MANUAL);
        return manual.analyze(option, request);
    }

    @Operation(operationId = "createManualIntroPrompt", summary = "Build a copy-paste prompt to regenerate the intro")
    @PostMapping(value = "/manual-prompts/intro", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, String> createManualIntroPrompt(@Valid @RequestBody ManualIntroPromptRequest request) {
        requireAnyManualEnabled();
        return Map.of("prompt", manual.buildIntroPrompt(request));
    }

    @Operation(operationId = "createManualIntro", summary = "Validate a pasted intro answer")
    @PostMapping(value = "/manual-intros", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public IntroParagraph createManualIntro(@Valid @RequestBody ManualIntroRequest request) {
        requireAnyManualEnabled();
        return manual.intro(request);
    }

    private void requireAnyManualEnabled() {
        options.resolve(null, AnalysisOptionId.Kind.MANUAL);
    }
}
