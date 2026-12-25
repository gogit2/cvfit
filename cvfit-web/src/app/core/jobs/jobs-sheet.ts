import { strToU8, zipSync } from 'fflate';

import { MergedJob, jobTitle } from './job-merge';
import { BOARD_NAMES, FIT_NAMES } from './jobs.models';

export const APPLICATION_STATUSES = ['To apply', 'Applied', 'Interview', 'Offer', 'Rejected'] as const;

/** Column titles and widths. */
const COLUMNS: readonly [string, number][] = [
  ['Fit', 13], ['Job', 28], ['Company', 20], ['Place', 16], ['Board', 14], ['Posted', 14], ['Saved on', 13],
  ['Link', 11], ['Status', 14], ['Applied on', 13], ['Notes', 30], ['Why', 50],
];
const LAST = 'L';
const WHY_CHARS = 48;
/** Excel's limits for one cell and one link. */
const MAX_TEXT = 32_767;
const MAX_LINK = 2_079;

/** Positions in <cellXfs> below. */
const STYLE = { header: 1, text: 2, strong: 3, fit: 4, link: 5, input: 6, inputDate: 7, date: 8 } as const;

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

/** Page text goes into XML: escape it and drop characters XML doesn't allow. */
function xml(value: string): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Always a text cell, so text from a job board can never run as a formula. */
const text = (ref: string, style: number, value: string | null) =>
  value
    ? `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value.slice(0, MAX_TEXT))}</t></is></c>`
    : `<c r="${ref}" s="${style}"/>`;

/** Excel counts days from 1899-12-30. */
const excelDay = (d: Date) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 86_400_000);

function webLink(url: string): string | null {
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) && parsed.href.length <= MAX_LINK ? parsed.href : null;
  } catch {
    return null;
  }
}

function styles(): string {
  const font = (extra = '', color = '1B1D22') => `<font>${extra}<sz val="10"/><color rgb="FF${color}"/><name val="Arial"/></font>`;
  const fill = (c: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`;
  const xf = (fontId: number, fillId: number, align: string, numFmt = 0) =>
    `<xf numFmtId="${numFmt}" fontId="${fontId}" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${numFmt ? ' applyNumberFormat="1"' : ''}><alignment vertical="center" ${align}/></xf>`;
  const left = 'horizontal="left" wrapText="1"';
  const dxf = (c: string) => `<dxf><font><b/></font><fill><patternFill patternType="solid"><bgColor rgb="FF${c}"/></patternFill></fill></dxf>`;
  return `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/></numFmts>
<fonts count="4">${font()}${font('<b/>', 'FFFFFF')}${font('<b/>')}${font('<u/>', '0B6B80')}</fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['0B6B80', 'ECD0A4', 'E3EFF1', 'FAF2E4'].map(fill).join('')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE3E0D9"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${[
    xf(1, 2, 'horizontal="left"'), xf(0, 0, left), xf(2, 3, 'horizontal="center"'), xf(2, 4, 'horizontal="center"'),
    xf(3, 0, 'horizontal="left"'), xf(0, 5, left), xf(0, 5, 'horizontal="left"', 164), xf(0, 0, 'horizontal="left"', 164),
  ].join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="4">${['E3EFF1', 'ECD0A4', 'CFE8D5', 'E5E4E0'].map(dxf).join('')}</dxfs></styleSheet>`;
}

/** The found jobs as an Excel file for following applications. Made in the browser; nothing is sent. */
export function jobsSheet(jobs: readonly MergedJob[], savedOn: Date): Uint8Array<ArrayBuffer> {
  const last = jobs.length + 1;
  const day = excelDay(savedOn);
  const links: { ref: string; url: string }[] = [];

  const rows = jobs.map((job, i) => {
    const r = i + 2;
    const { best } = job;
    const url = webLink(best.url);
    if (url) links.push({ ref: `H${r}`, url });
    const boards = [...new Set([best, ...job.sources].map((s) => BOARD_NAMES[s.board]))].join(', ');
    const lines = Math.ceil(best.reason.length / WHY_CHARS);
    return `<row r="${r}" ht="${Math.min(400, Math.max(32, lines * 13 + 6))}" customHeight="1">${[
      text(`A${r}`, best.label === 'STRONG_FIT' ? STYLE.strong : STYLE.fit, FIT_NAMES[best.label]),
      text(`B${r}`, STYLE.text, jobTitle(job)),
      text(`C${r}`, STYLE.text, best.company ?? (best.author ? `Posted by ${best.author}` : null)),
      text(`D${r}`, STYLE.text, best.place),
      text(`E${r}`, STYLE.text, boards),
      text(`F${r}`, STYLE.text, best.date),
      `<c r="G${r}" s="${STYLE.date}"><v>${day}</v></c>`,
      url ? text(`H${r}`, STYLE.link, 'Open job') : text(`H${r}`, STYLE.text, best.url),
      text(`I${r}`, STYLE.input, APPLICATION_STATUSES[0]),
      `<c r="J${r}" s="${STYLE.inputDate}"/>`,
      `<c r="K${r}" s="${STYLE.input}"/>`,
      text(`L${r}`, STYLE.text, best.reason),
    ].join('')}</row>`;
  });

  const header = COLUMNS.map(([name], i) => text(`${String.fromCharCode(65 + i)}1`, STYLE.header, name)).join('');
  const rules = APPLICATION_STATUSES.slice(1)
    .map((s, i) => `<cfRule type="expression" dxfId="${i}" priority="${i + 1}"><formula>$I2="${s}"</formula></cfRule>`)
    .join('');
  // The order of these elements is fixed by the file format.
  const sheet = `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${LAST}${last}"/>
<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/><cols>${COLUMNS.map(([, w], i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData><row r="1" ht="26" customHeight="1">${header}</row>${rows.join('')}</sheetData>
<autoFilter ref="A1:${LAST}${last}"/>${
    jobs.length
      ? `<conditionalFormatting sqref="I2:I${last}">${rules}</conditionalFormatting>
<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="I2:I${last}"><formula1>"${APPLICATION_STATUSES.join(',')}"</formula1></dataValidation></dataValidations>`
      : ''
  }${links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l.ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/></worksheet>`;

  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="My applications" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'My applications'!$A$1:$${LAST}$${last}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles(),
    'xl/worksheets/sheet1.xml': sheet,
    'xl/worksheets/_rels/sheet1.xml.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships">${links.map((l, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/hyperlink" Target="${xml(l.url)}" TargetMode="External"/>`).join('')}</Relationships>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, content]) => [path, strToU8(content)])));
}

/** For example cvfit-jobs-2026-12-25.xlsx, in the user's own time zone. */
export function jobsSheetName(savedOn: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `cvfit-jobs-${savedOn.getFullYear()}-${two(savedOn.getMonth() + 1)}-${two(savedOn.getDate())}.xlsx`;
}
