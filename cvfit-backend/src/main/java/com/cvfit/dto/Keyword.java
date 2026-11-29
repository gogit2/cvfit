package com.cvfit.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * An important job keyword as written in the job description, with up to 3 equivalent terms
 * (English/Arabic) so matching works across languages (FR-017b).
 */
public record Keyword(
        @NotBlank @Size(max = 60) String term,
        @NotNull @Size(max = 3) List<@NotBlank @Size(max = 60) String> variants) {
}
