import { POWER_ALL_ACCEPTED_TEX, POWER_ORIGINAL_TEX, POWER_RESULT } from '../../testing/power-fixtures';
import { assembleTex, coverageAfter, groupItemText, liftStatus, plainTex, poweredFileName } from './tex-assembler';

describe('tex-assembler', () => {
  const doc = POWER_RESULT.document;
  const changes = POWER_RESULT.changes;
  const all = new Map(changes.map((c) => [c.id, true]));
  const none = new Map(changes.map((c) => [c.id, false]));

  it('rebuilds the original file exactly when no change is accepted', () => {
    expect(assembleTex(doc, changes, none)).toBe(POWER_ORIGINAL_TEX);
    expect(assembleTex(doc, changes, new Map())).toBe(POWER_ORIGINAL_TEX);
  });

  it('matches the backend output when every change is accepted', () => {
    expect(assembleTex(doc, changes, all)).toBe(POWER_ALL_ACCEPTED_TEX);
  });

  it('applies a single accepted edit and keeps the rest', () => {
    const edit = changes.find((c) => c.type === 'SURFACE')!;
    const out = assembleTex(doc, changes, new Map([[edit.id, true]]));
    expect(out).toContain(edit.after!);
    expect(out).not.toContain(edit.before!.trim() + '\n');
    expect(out).toContain('% secret note');
    expect(out.length).toBeGreaterThan(POWER_ORIGINAL_TEX.length);
  });

  it('applies an accepted reorder and an edit inside a moved item', () => {
    const reorder = changes.find((c) => c.type === 'REORDER')!;
    const edit = changes.find((c) => c.segmentId === 'S11')!;
    const out = assembleTex(doc, changes, new Map([[reorder.id, true], [edit.id, true]]));
    const improved = out.indexOf(edit.after!);
    const led = out.indexOf('Led a team of four engineers');
    expect(improved).toBeGreaterThan(-1);
    expect(improved).toBeLessThan(led);
    expect(out).toContain('\\begin{itemize}\n  \\item Developed');
  });

  it('lifts coverage only for accepted changes', () => {
    expect(liftStatus('GAP', true)).toBe('PARTIAL');
    expect(liftStatus('PARTIAL', true)).toBe('MET');
    expect(liftStatus('MET', false)).toBe('MET');
    expect(liftStatus('GAP', false)).toBe('GAP');
    const after = coverageAfter(POWER_RESULT.requirements, changes, all);
    expect(after.get('R1')).toBe('MET');
    expect(after.get('R5')).toBe('GAP');
    expect(coverageAfter(POWER_RESULT.requirements, changes, none).get('R1')).toBe('PARTIAL');
  });

  it('names the download after the original file', () => {
    expect(poweredFileName('my_cv.tex')).toBe('my_cv-powered.tex');
    expect(poweredFileName('CV.TEX')).toBe('CV-powered.tex');
    expect(poweredFileName(null)).toBe('cv-powered.tex');
  });
});

describe('groupItemText / plainTex', () => {
  it('strips LaTeX for display', () => {
    expect(plainTex('\\item Built \\textbf{fast} APIs 50\\% quicker % note')).toBe('Built fast APIs 50% quicker');
  });

  it('returns readable text for every group item', () => {
    const doc = POWER_RESULT.document;
    for (const item of doc.groups.flatMap((g) => g.items)) {
      const text = groupItemText(doc, item.id);
      expect(text.length).toBeGreaterThan(5);
      expect(text).not.toContain('\\item');
    }
  });
});
