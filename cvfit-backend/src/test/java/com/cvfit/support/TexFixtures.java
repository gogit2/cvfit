package com.cvfit.support;

import com.cvfit.config.PowerProperties;
import com.cvfit.power.tex.TexSegmenter;
import com.cvfit.privacy.ContactRedactor;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** Reads LaTeX fixtures from {@code src/test/resources/tex/} and job descriptions from {@code jd/}. */
public final class TexFixtures {

    /** Fixtures that are valid CVs (round trip must be exact). */
    public static final List<String> VALID = List.of("moderncv-sample.tex", "awesomecv-sample.tex",
            "article-sample.tex", "article-crlf.tex", "arabic-sample.tex", "fragment-sample.tex", "custom-section-sample.tex", "rsection-sample.tex",
            "nosection-sample.tex");

    private TexFixtures() {
    }

    public static byte[] bytes(String name) {
        try (InputStream in = TexFixtures.class.getResourceAsStream("/tex/" + name)) {
            if (in == null) {
                throw new IllegalArgumentException("Missing tex fixture: " + name);
            }
            return in.readAllBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static String text(String name) {
        return new String(bytes(name), StandardCharsets.UTF_8);
    }

    public static String jd(String name) {
        try (InputStream in = TexFixtures.class.getResourceAsStream("/jd/" + name)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).strip();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public static TexSegmenter segmenter() {
        return segmenter(150);
    }

    public static TexSegmenter segmenter(int maxSegments) {
        return new TexSegmenter(new ContactRedactor(), new PowerProperties(90, maxSegments));
    }
}
