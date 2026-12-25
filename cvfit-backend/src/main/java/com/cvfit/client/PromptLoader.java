package com.cvfit.client;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * Loads versioned prompt files from {@code classpath:prompts/{id}.md}. Each file has a
 * {@code ## System} and a {@code ## User} section; {@code {{name}}} placeholders are substituted in a
 * single pass, so placeholder-like text inside user content is never expanded.
 */
@Component
public class PromptLoader {

    public static final List<String> PROMPT_IDS = List.of("extract-v1", "match-v1", "intro-v1", "manual-v1", "manual-intro-v1",
            "power-extract-v1", "power-rewrite-v1", "power-manual-v1",
            "job-plan-v1", "job-step-v1");

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{([a-zA-Z0-9_]+)}}");
    private static final String SYSTEM_HEADER = "## System";
    private static final String USER_HEADER = "## User";

    private final Map<String, Template> cache = new ConcurrentHashMap<>();

    public PromptLoader() {
        this(PROMPT_IDS);
    }

    /** Fails fast at startup if any required prompt is missing or malformed. */
    public PromptLoader(List<String> requiredIds) {
        requiredIds.forEach(this::template);
    }

    public AiPrompt build(String promptId, Map<String, String> vars, double temperature, int maxTokens) {
        Template t = template(promptId);
        return new AiPrompt(promptId, substitute(t.system(), vars), substitute(t.user(), vars), temperature, maxTokens);
    }

    private Template template(String promptId) {
        return cache.computeIfAbsent(promptId, PromptLoader::load);
    }

    private static Template load(String promptId) {
        ClassPathResource resource = new ClassPathResource("prompts/" + promptId + ".md");
        if (!resource.exists()) {
            throw new IllegalStateException("Missing prompt file: prompts/" + promptId + ".md");
        }
        String text;
        try (InputStream in = resource.getInputStream()) {
            text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read prompt file: " + promptId, e);
        }
        int s = text.indexOf(SYSTEM_HEADER);
        int u = text.indexOf(USER_HEADER);
        if (s < 0 || u < 0 || u < s) {
            throw new IllegalStateException("Prompt " + promptId + " must contain '## System' then '## User' sections");
        }
        String system = text.substring(s + SYSTEM_HEADER.length(), u).strip();
        String user = text.substring(u + USER_HEADER.length()).strip();
        return new Template(system, user);
    }

    static String substitute(String template, Map<String, String> vars) {
        Matcher m = PLACEHOLDER.matcher(template);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String key = m.group(1);
            if (!vars.containsKey(key)) {
                throw new IllegalArgumentException("Missing prompt variable: " + key);
            }
            m.appendReplacement(sb, Matcher.quoteReplacement(vars.get(key)));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private record Template(String system, String user) {
    }
}
