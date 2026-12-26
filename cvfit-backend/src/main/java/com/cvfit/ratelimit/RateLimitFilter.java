package com.cvfit.ratelimit;

import com.cvfit.config.CvfitProperties;
import com.cvfit.error.ErrorCode;
import com.cvfit.error.ProblemFactory;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.ConsumptionProbe;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Per-IP rate limiting with in-memory Bucket4j buckets (FR-023, research R8). X-Forwarded-For is
 * honoured only when the direct peer is a configured trusted proxy. On hosts whose proxy addresses change,
 * {@code cvfit.client-ip-header} names the header that proxy always sets itself.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class RateLimitFilter extends OncePerRequestFilter {

    static final String ANALYSES = "/api/v1/analyses";
    static final String INTROS = "/api/v1/intros";
    static final String POWER = "/api/v1/power-cvs";
    static final String JOB_PLANS = "/api/v1/job-search-plans";
    static final String JOB_STEPS = "/api/v1/job-search-steps";
    static final java.util.Set<String> MANUAL = java.util.Set.of("/api/v1/manual-prompts", "/api/v1/manual-analyses",
            "/api/v1/manual-prompts/intro", "/api/v1/manual-intros",
            "/api/v1/power-manual-prompts", "/api/v1/power-manual-results");
    private static final Pattern IP = Pattern.compile("[0-9a-fA-F.:]{2,45}");
    private static final int MAX_TRACKED_CLIENTS = 100_000;

    private final CvfitProperties properties;
    private final ObjectMapper objectMapper;
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    public RateLimitFilter(CvfitProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !"POST".equals(request.getMethod())
                || !(ANALYSES.equals(path) || INTROS.equals(path) || POWER.equals(path) || MANUAL.contains(path)
                || JOB_PLANS.equals(path) || JOB_STEPS.equals(path));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        int perHour;
        String bucketKey;
        if (MANUAL.contains(path)) {
            perHour = properties.rate().manualPerHour();
            bucketKey = "manual"; // one shared bucket for all manual endpoints
        } else if (POWER.equals(path)) {
            perHour = properties.rate().powerPerHour();
            bucketKey = "power";
        } else if (JOB_PLANS.equals(path)) {
            perHour = properties.rate().jobPlansPerHour();
            bucketKey = "job-plans";
        } else if (JOB_STEPS.equals(path)) {
            perHour = properties.rate().jobStepsPerHour();
            bucketKey = "job-steps";
        } else {
            perHour = ANALYSES.equals(path) ? properties.rate().analysesPerHour() : properties.rate().introsPerHour();
            bucketKey = path;
        }
        if (buckets.size() > MAX_TRACKED_CLIENTS) {
            buckets.clear(); // crude memory bound for a single-instance MVP
        }
        Bucket bucket = buckets.computeIfAbsent(bucketKey + "|" + clientIp(request), k -> newBucket(perHour));
        ConsumptionProbe probe = bucket.tryConsumeAndReturnRemaining(1);
        if (probe.isConsumed()) {
            chain.doFilter(request, response);
            return;
        }
        int retryAfter = (int) Math.max(1, Duration.ofNanos(probe.getNanosToWaitForRefill()).toSeconds());
        response.setStatus(ErrorCode.RATE_LIMITED.status().value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfter));
        objectMapper.writeValue(response.getOutputStream(), ProblemFactory.of(ErrorCode.RATE_LIMITED, retryAfter));
    }

    private static Bucket newBucket(int perHour) {
        return Bucket.builder()
                .addLimit(Bandwidth.builder().capacity(perHour).refillIntervally(perHour, Duration.ofHours(1)).build())
                .build();
    }

    String clientIp(HttpServletRequest request) {
        String remote = request.getRemoteAddr();
        if (!properties.clientIpHeader().isBlank()) {
            String client = request.getHeader(properties.clientIpHeader());
            return client != null && IP.matcher(client).matches() ? client : remote;
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank() && properties.trustedProxies().contains(remote)) {
            return forwarded.split(",")[0].strip();
        }
        return remote;
    }

    /** Test hook: forget all buckets. */
    public void reset() {
        buckets.clear();
    }
}
