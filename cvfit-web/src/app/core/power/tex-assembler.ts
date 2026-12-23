import { Change, CoverageStatus, DocumentModel, Piece, RequirementCoverage } from './power.models';

/**
 * Rebuilds the .tex file from the document model (research R7): accepted edits replace segment
 * text, accepted reorders change item order, everything else stays byte-for-byte as uploaded.
 * With no change accepted the result equals the original file.
 */
export function assembleTex(
  doc: DocumentModel,
  changes: readonly Change[],
  accepted: ReadonlyMap<string, boolean>,
): string {
  const segmentText = new Map(doc.segments.map((s) => [s.id, s.original]));
  const groupOrder = new Map<string, string[]>();
  for (const c of changes) {
    if (!accepted.get(c.id)) continue;
    if (c.segmentId && c.after != null) segmentText.set(c.segmentId, c.after);
    if (c.groupId && c.order) groupOrder.set(c.groupId, c.order);
  }
  const groups = new Map(doc.groups.map((g) => [g.id, g]));
  const out: string[] = [];

  const append = (pieces: readonly Piece[]): void => {
    for (const p of pieces) {
      if (p.kind === 'FIXED') {
        out.push(p.text ?? '');
      } else if (p.kind === 'SEGMENT') {
        out.push(segmentText.get(p.segmentId ?? '') ?? '');
      } else {
        const group = groups.get(p.groupId ?? '');
        if (!group) continue;
        const byId = new Map(group.items.map((i) => [i.id, i]));
        const order = groupOrder.get(group.id);
        const items = order ? order.map((id) => byId.get(id)).filter((i) => !!i) : group.items;
        items.forEach((item, k) => {
          append(item!.pieces);
          if (k < group.separators.length) out.push(group.separators[k]);
        });
      }
    }
  };
  append(doc.pieces);
  return out.join('');
}

/** Coverage rule (data-model.md): a kept change lifts GAP → PARTIAL and PARTIAL → MET. */
export function liftStatus(before: CoverageStatus, targeted: boolean): CoverageStatus {
  if (!targeted || before === 'MET') return before;
  return before === 'GAP' ? 'PARTIAL' : 'MET';
}

/** Coverage of each requirement given the accepted changes. */
export function coverageAfter(
  requirements: readonly RequirementCoverage[],
  changes: readonly Change[],
  accepted: ReadonlyMap<string, boolean>,
): Map<string, CoverageStatus> {
  const targeted = new Set(changes.filter((c) => accepted.get(c.id)).flatMap((c) => c.requirementIds));
  return new Map(requirements.map((r) => [r.id, liftStatus(r.before, targeted.has(r.id))]));
}

/** "cv.tex" → "cv-powered.tex". */
export function poweredFileName(originalName: string | null | undefined): string {
  const base = (originalName ?? 'cv.tex').replace(/\.tex$/i, '') || 'cv';
  return `${base}-powered.tex`;
}

/** Readable text of a group item for the review (LaTeX commands and braces stripped). */
export function groupItemText(doc: DocumentModel, itemId: string): string {
  const segments = new Map(doc.segments.map((s) => [s.id, s.original]));
  const item = doc.groups.flatMap((g) => g.items).find((i) => i.id === itemId);
  if (!item) return itemId;
  const raw = item.pieces
    .map((p) => (p.kind === 'FIXED' ? (p.text ?? '') : p.kind === 'SEGMENT' ? (segments.get(p.segmentId ?? '') ?? '') : ''))
    .join('');
  return plainTex(raw) || itemId;
}

/** Very small LaTeX → text for display only (never used to build the file). */
export function plainTex(tex: string): string {
  return tex
    .replace(/(^|[^\\])%.*$/gm, '$1')
    .replace(/\\item\b(\[[^\]]*\])?/g, ' ')
    .replace(/\\([&%$#_{}])/g, '$1')
    .replace(/\\[a-zA-Z@]+\*?(\[[^\]]*\])?/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/~/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
