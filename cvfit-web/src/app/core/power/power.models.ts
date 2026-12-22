import { AnalysisOptionId, ManualOptionId } from '../api.models';

/** Power my CV API shapes (specs/004-power-my-cv/contracts/openapi-delta.yaml). */

export type CoverageStatus = 'MET' | 'PARTIAL' | 'GAP';
export type ChangeType = 'REWORD' | 'SURFACE' | 'SHORTEN' | 'REORDER';

/** Exactly one of text / segmentId / groupId is set, matching kind. */
export interface Piece {
  kind: 'FIXED' | 'SEGMENT' | 'GROUP';
  text?: string | null;
  segmentId?: string | null;
  groupId?: string | null;
}

export interface SegmentView {
  id: string;
  original: string;
  locked: boolean;
}

export interface GroupItemView {
  id: string;
  pieces: Piece[];
}

export interface GroupView {
  id: string;
  items: GroupItemView[];
  /** Whitespace between item slots (items.length − 1); stays in place when items move. */
  separators: string[];
}

export interface DocumentModel {
  pieces: Piece[];
  segments: SegmentView[];
  groups: GroupView[];
}

export interface Change {
  id: string;
  type: ChangeType;
  segmentId?: string | null;
  groupId?: string | null;
  before?: string | null;
  after?: string | null;
  order?: string[] | null;
  requirementIds: string[];
  evidence: string[];
  reason: string;
}

export interface RequirementCoverage {
  id: string;
  text: string;
  category: 'SKILLS' | 'EXPERIENCE' | 'EDUCATION';
  priority: 'MUST' | 'NICE';
  before: CoverageStatus;
  /** With all changes accepted; the client recomputes it from the accepted set. */
  after: CoverageStatus;
}

export interface PowerGap {
  requirementId: string;
  requirementText: string;
  suggestion: string;
}

export interface PowerSummary {
  totalRequirements: number;
  addressedBefore: number;
  addressedAfter: number;
  changes: number;
  droppedChanges: number;
}

export interface PowerResult {
  option: AnalysisOptionId | string;
  document: DocumentModel;
  requirements: RequirementCoverage[];
  changes: Change[];
  gaps: PowerGap[];
  summary: PowerSummary;
  notes: string[];
}

export interface PowerManualPrompt {
  prompt: string;
  texSource: string;
  desktopUrl: string;
  webUrl: string;
  promptChars: number;
}

export interface PowerManualResultRequest {
  option: ManualOptionId;
  texSource: string;
  answer: string;
}
