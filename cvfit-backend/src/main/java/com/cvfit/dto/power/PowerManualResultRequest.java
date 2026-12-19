package com.cvfit.dto.power;

/** Pasted answer plus the .tex source (re-segmented on the server; research R8). */
public record PowerManualResultRequest(String option, String texSource, String answer) {

    public static final int MAX_TEX_SOURCE_CHARS = 200_000;
}
