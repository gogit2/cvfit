# Research: Power My CV

All Technical Context unknowns are resolved below. Format: Decision / Rationale / Alternatives.

## R1 — How the AI edits LaTeX without breaking it

**Decision**: The AI never sees or returns the raw file. `TexSegmenter` splits the file into an
ordered list of **pieces**: `FIXED` text (preamble, commands, braces, environments, comments,
whitespace) and `SEGMENT` references (editable or locked text runs), with `GROUP`s for list
environments whose items may be reordered. The AI gets a JSON list of segments (`id`, redacted
text, `kind`, `section` heading) and returns edits by segment id and new item orders by group id.
The output is rebuilt by concatenating pieces with the chosen segment text.

**Rationale**: Structure is preserved by construction (Principle VIII): preamble, macros, argument
counts, environments and comments are never part of anything the AI can change. Any subset of
accepted changes is still safe, which makes per-change accept/reject trivial and correct.

**Alternatives**: (a) AI returns a whole new `.tex` then diff/validate — large output, easy to
break, hard to attribute changes. (b) AI returns line-based patches — fragile offsets, can touch
markup. (c) Full LaTeX parser library (e.g., a Java port of a TeX parser) — heavy, new dependency,
still needs custom segment rules; rejected per Principle VI.

## R2 — Segmentation rules

**Decision**:
- Body = between `\begin{document}` and `\end{document}`; if absent (a fragment used via `\input`),
  the whole file is body. Everything before the body is one `FIXED` piece.
- Inside the body a small tokenizer recognises: commands `\name` (+ `*`), `{…}` / `[…]` groups,
  `%` comments to end of line (not `\%`), math `$…$` / `\(…\)` / `\[…\]`, and verbatim-like
  environments (`verbatim`, `lstlisting`, `minted`, `comment`) which become `FIXED`.
- **Segment** = a maximal run of prose: text plus inline formatting commands from an allowlist
  (`\textbf`, `\textit`, `\emph`, `\underline`, `\texttt`, `\textsc`, `\small`… and escapes
  `\& \% \$ \# \_ \{ \} \textbackslash ~ --`) found (1) after `\item` up to the next `\item` / list
  end, (2) as a paragraph in the body, or (3) as a brace argument of any other command.
  Arguments of `\href`'s first arg, `\url`, `\includegraphics`, `\label`, `\ref`, `\cite`, `\input`,
  `\include`, `\usepackage`, `\begin`, `\end` and command definitions are `FIXED`.
- **Locked** segments (sent to the AI for context, never changeable): ≤ 8 words and not a list of
  ≥ 3 comma/semicolon/`\textbullet`-separated items (titles, employers, dates, degrees, headings);
  any segment containing contact details (detected by `ContactRedactor` patterns) or inside the
  first block before the first `\section` (header with name/contact).
- **Skills segment**: a list of ≥ 3 separated items; editable, but every original item must stay
  (reorder and additions only) and additions must exist elsewhere in the CV (FactGuard).
- **Group** = an `itemize` / `enumerate` / `description` environment (or a cv-class list such as
  `cvitems`); items are whole source ranges, so reordering moves bullets with their markup.
  Reordering whole entries (jobs) is not supported in v1 (chronology; low value; more risk).
- Unbalanced braces/environments anywhere in the body → `LATEX_UNSAFE_TO_EDIT` (we refuse rather
  than guess). Fewer than 3 editable segments or < 200 non-whitespace chars of text → 
  `LATEX_NO_CV_CONTENT`.
- `\input` / `\include` targets are noted (`notes[]`: "content in other files was not tailored").

**Rationale**: Covers common CV classes (moderncv `\cventry{}{}{}{}{}{}`, awesome-cv `\cvitems`,
plain `article` with `itemize`) without per-class code; short args stay locked, which protects
facts automatically.

**Alternatives**: per-template adapters (moderncv, awesome-cv…) — better precision, but endless
templates; can be added later as optional rules.

## R3 — Truthfulness checks (FactGuard + ChangeVerifier)

**Decision**: A change is kept only if all hold:
1. Target segment exists, is editable (not locked); a group order is a permutation of all items.
2. `evidence[]` non-empty; each quote is verified against the original (redacted) CV text with the
   existing `EvidenceVerifier`/`TextNormalizer`.
3. **Numbers**: every digit run in the new text (years, %, counts, versions) appears in the
   original CV text.
4. **New terms**: tokens that look like tools/names (contain an uppercase letter after the first
   char, digits, or `+ # . /`, e.g. `Kubernetes`, `C#`, `CI/CD`, `AWS`) and are not in the original
   segment must appear somewhere else in the original CV text (normalized). This allows
   "surfacing" but blocks invented skills.
5. Skills segment: all original items still present.
6. Length: new text ≤ 1.5 × original length + 40 chars and not empty.
7. `TexSafetyChecker` passes (R4).

Dropped changes are counted (`droppedChanges`) and never shown; requirements they targeted stay
gaps. Acronym expansions that introduce a JD-only term are dropped (strict by design); the gap
suggestion then tells the user "if you used X, add it".

**Rationale**: deterministic, testable, conservative (Principle I). Job-language rewording of
ordinary words ("led", "stakeholders", "delivered") passes; new facts do not.

**Alternatives**: second AI pass as a "fact checker" — non-deterministic, costs more; can be added
later as an extra filter, never as the only one.

## R4 — LaTeX safety of new segment text

**Decision**: `TexSafetyChecker` on each new segment text: balanced `{}` (ignoring `\{ \}`), no
`\begin`/`\end`, no `$`, no `%` comment start, only allowlisted commands or commands already
present in the original segment, same `\\`/`\newline` count is not required. Before checking,
`TexEscaper` escapes bare `& % $ # _ ^ ~` that the AI wrote as plain text (the prompt asks for
plain text with optional allowlisted formatting). Unicode (including Arabic) passes through
unchanged; if the original segment used `\textarabic{}`/RTL commands they must remain.

**Rationale**: with R1 only segment text can break the file; these checks cover the ways text can
break compilation.

**Alternatives**: compiling the result server-side with a TeX engine — heavy install, slow,
security exposure (shell escape); rejected. Users compile locally; quickstart has an optional
`latexmk` check for fixtures.

## R5 — AI pipeline and prompts

**Decision**: server options, two steps (Principle IV):
1. `power-extract-v1`: input = JD only → `{requirements[{id,text,category,priority}],
   keywords[]}` (same shape as `JobProfile` requirements, max 40). Reuses existing DTO validation.
2. `power-rewrite-v1`: input = requirements JSON + segments JSON (id, kind, section, locked,
   redacted text) + groups JSON → `{coverageBefore[{requirementId,status,segmentIds}],
   edits[{segmentId,newText,type,requirementIds,evidence[],reason}],
   reorders[{groupId,order[],requirementIds,reason}], gaps[{requirementId,suggestion}]}`.
   Temperature 0.2, max tokens 12,000.
Manual options: one `power-manual-v1` prompt combining both steps; answer adds `requirements` to
the rewrite output (contract: [contracts/power-answer.md](contracts/power-answer.md)).
Strict JSON + max 2 retries via `StructuredAiCaller`; extra validation feeds violation categories
back (e.g., "edit targets locked segment S12") without user content.

**Rationale**: matches the existing two-step design; the AI in step 2 sees only code-built
structured JSON, never the raw file.

**Alternatives**: one step for server options — simpler but breaks Principle IV's two-step rule.

## R6 — Coverage before/after (summary, SC-003)

**Decision**: `coverageBefore` comes from the AI (verified: a MET/PARTIAL status needs at least one
cited segment whose original text supports it — otherwise downgraded to GAP). "After" status of a
requirement = before status, upgraded to PARTIAL/MET only when at least one **kept** change targets
it (MET if before was PARTIAL or the change is SURFACE into skills/summary; else PARTIAL). The
client recomputes "after" from accepted changes using the same rule (shared table in contract).

**Rationale**: deterministic in code (Principle III); no free-form AI scores.

## R7 — Document model returned to the browser

**Decision**: response carries `document.pieces` (FIXED text / SEGMENT id / GROUP id), `segments`
(id, original, locked), `groups` (id, items[{id, pieces}]) and `changes`. The client builds the file
by walking pieces; for groups it uses the accepted order (else original) and recurses into item
pieces. Server test: assembling with no changes equals the original string exactly (all fixtures);
Jest test on the same JSON fixtures.

**Rationale**: no offset arithmetic across Java/JS string encodings; exact round-trip; nothing kept
on the server (Principle II).

**Alternatives**: return final `.tex` + change list — then per-change rejection needs a second
server call or client patching with offsets.

## R8 — Manual flow statelessness

**Decision**: `/power-manual-prompts` (multipart) returns the prompt plus `texSource` (decoded
UTF-8 text). `/power-manual-results` (JSON) receives `texSource` + `answer` + `option`; the server
re-runs `TexDetector` + `TexSegmenter` (deterministic, same ids) and the same verification. Max
`texSource` 200,000 chars; answer ≤ 100,000 chars (existing limit).

**Rationale**: same pattern as 002 (`cvText` round-trip); no server state.

## R9 — Frontend design

**Decision**: new lazy route `/power` with `PowerWizardComponent` and `PowerStore` (signals),
steps: Upload `.tex` → Job → Option (+consent) → Run with your AI (manual only) → Review. Reuse
`upload-dropzone` (new `accept` input), `option-picker`, manual prompt/answer parts and stepper.
Review: summary bar (changes kept, coverage before → after, gaps), change cards with word-level
before/after diff (small LCS diff in `word-diff.ts`, no dependency), requirement chips, evidence
quote, accept toggle (default on), "Accept all / Reject all", gaps with suggestions, notes, and
**Download .tex** (`Blob`, UTF-8, name `<original-base>-powered.tex`, original line endings kept).
All user text rendered with `dir="auto"`. Entry points: hero second CTA; results step button
"Power my CV" → `JobHandoffService.set(jd)` → `/power` (JD prefilled; file + option + consent asked
again).

**Rationale**: reuses tested parts; keeps the existing analysis wizard untouched apart from one
button.

## R10 — Limits, timeouts, rate limits, errors

**Decision**:
- `AiPrompt` gets optional `timeoutSeconds`; Claude/Gemini clients use it when set (rewrite step
  90 s; `CVFIT_POWER_AI_TIMEOUT_SECONDS`). Ollama keeps its own (longer) timeout.
- `CVFIT_RATE_POWER_PER_HOUR` (default 10) for `/power-cvs`; power manual endpoints share the
  manual bucket.
- Max editable segments sent: 150 (`CVFIT_POWER_MAX_SEGMENTS`); beyond that, the rest are sent as
  locked context and a note tells the user only the first part was tailored.
- New error codes: `NOT_LATEX` (415, "Upload your CV's .tex source file, saved as UTF-8 text."),
  `LATEX_NO_CV_CONTENT` (422), `LATEX_UNSAFE_TO_EDIT` (422, e.g. unbalanced braces — "Make sure
  the file compiles, then try again."). If every change is dropped the result is still returned
  with 0 changes and the note "No safe improvements were found".
