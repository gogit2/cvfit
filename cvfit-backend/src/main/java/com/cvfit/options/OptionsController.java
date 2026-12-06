package com.cvfit.options;

import com.cvfit.dto.AnalysisOption;
import io.swagger.v3.oas.annotations.Operation;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class OptionsController {

    private final AvailabilityService availability;

    public OptionsController(AvailabilityService availability) {
        this.availability = availability;
    }

    @Operation(operationId = "listOptions", summary = "Analysis options enabled on this server, with current availability")
    @GetMapping(value = "/options", produces = MediaType.APPLICATION_JSON_VALUE)
    public List<AnalysisOption> listOptions() {
        return availability.options();
    }
}
