# Security & Privacy Review (T094)

**Date**: 2026-12-01 | **Scope**: `cvfit-backend` and `cvfit-web` as of the initial implementation
**Method**: code review plus a local run of the packaged jar (no API key) with `curl`.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Swagger UI disabled in `prod` profile | PASS (config) | `application-prod.yml` sets `springdoc.swagger-ui.enabled=false`. Default profile serves it (302 to UI) — intended for dev only |
| 2 | Actuator exposes `health` only | PASS | `ApiContractIT.docsNotExposedThroughActuatorBeyondHealth`: `/actuator/health` 200, `/actuator/env` 404 |
| 3 | CORS restricted to configured origins | PASS | Local run: preflight from `http://localhost:4200` returns `Access-Control-Allow-Origin`; from `http://evil.example` returns 403 |
| 4 | No logger statement logs CV/JD/profile/AI text | PASS | Reviewed all 11 `log.*` calls in `cvfit-backend/src/main/java`: they log prompt IDs, status codes, error codes/types, counts, lengths, durations and token usage only. `LogPrivacyIT` and `ClaudeAiClientTest` assert canary strings never appear in logs |
| 5 | API key only from environment | PASS | `cvfit.ai.api-key=${ANTHROPIC_API_KEY:}`; `CvfitProperties.Ai#toString` omits the key; `ClaudeAiClientTest` asserts the key is not logged |
| 6 | No CV data written to disk | PASS | Multipart `file-size-threshold` (6 MB) above the max file size; `LogPrivacyIT` checks no new temp files are created |
| 7 | Error responses leak no content/stack traces | PASS | `server.error.include-*` set to never; catch-all handler returns a generic message and logs exception type only |
| 8 | Upload limits enforced | PASS | Container limit (`UploadLimitIT`, real server, 7 MB → 413) plus app-level check (`AnalysisControllerIT`, 6 MB → 413) |
| 9 | Zip-bomb protection for DOCX | PASS (config) | `ZipSecureFile` min inflate ratio 0.01, max entry 20 MB; type detection reads only the ZIP central directory |
| 10 | Prompt injection | PASS (design + test) | User text is wrapped in tagged data blocks; scores are computed in code; `AnalysisControllerIT.injectionCvIsScoredNormally` |
| 11 | Web app stores nothing | PASS | `analysis.store.ts` uses signals only; store spec asserts no Web Storage writes |

## Residual risks / follow-ups

- **Rate limiter is in-memory and per instance.** It resets on restart and isn't shared across
  instances; the map is cleared wholesale above 100k clients. Revisit before scaling out
  (research R8).
- **No automatic fabrication check for intro/suggestion prose** (analysis finding G3): relies on
  prompt rules plus the manual SC-003 review in T095.
- **Spring Boot 3.5.x is the last 3.x line and its open-source support window is likely over or
  close to it** (verify on spring.io); the constitution mandates Spring Boot 3. Plan an upgrade path
  (constitution amendment to allow Boot 4) or commercial support.
- `commons-compress` is used directly in `FileTypeDetector` via POI's transitive dependency;
  declare it explicitly if POI ever drops it.
