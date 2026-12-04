import { BusinessTripRequest } from '../types';
import { formatClockTime, formatTripDay, getClockTimeDisplayRows } from './businessTripClockTimes';
import { toTaipeiString } from './util/utility';

// Builds the 因公免刷卡 form's second page — the per-day 上下班時間 table that used
// to be a separate .xlsx — as raw WordprocessingML, appended after the rendered
// template so it inherits the template's page setup (A5 landscape).

const FONT = '<w:rFonts w:ascii="標楷體" w:eastAsia="標楷體" w:hAnsi="標楷體" w:hint="eastAsia"/>';

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const run = (text: string, { size = 24, bold = false } = {}) =>
  `<w:r><w:rPr>${FONT}${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>` +
  `<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;

const paragraph = (runs: string, { align = 'left', pageBreakBefore = false, spacingAfter = 120 } = {}) =>
  `<w:p><w:pPr>${pageBreakBefore ? '<w:pageBreakBefore/>' : ''}` +
  `<w:spacing w:after="${spacingAfter}"/><w:jc w:val="${align}"/></w:pPr>${runs}</w:p>`;

// 天數 | 日期 | 上班時間 | 下班時間 — sums to the template's text width (11907 − 2×851)
const COLUMNS = [
  { header: '天數', width: 1600 },
  { header: '日期', width: 3400 },
  { header: '上班時間', width: 2600 },
  { header: '下班時間', width: 2600 }
];
const TABLE_WIDTH = COLUMNS.reduce((sum, col) => sum + col.width, 0);

const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`;

const cell = (text: string, width: number, { header = false } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>` +
  (header ? '<w:shd w:val="clear" w:color="auto" w:fill="D9D9D9"/>' : '') +
  `<w:vAlign w:val="center"/></w:tcPr>` +
  paragraph(run(text, { bold: header }), { align: 'center', spacingAfter: 0 }) +
  `</w:tc>`;

const tableRow = (texts: string[], { header = false } = {}) =>
  `<w:tr><w:trPr>${header ? '<w:tblHeader/>' : ''}<w:trHeight w:val="400"/></w:trPr>` +
  texts.map((text, i) => cell(text, COLUMNS[i].width, { header })).join('') +
  `</w:tr>`;

/** The second page's XML, or '' when the trip has nothing to list (legacy trip with no recorded times). */
export const buildClockTimesPageXml = (trip: BusinessTripRequest): string => {
  const rows = getClockTimeDisplayRows(trip);
  if (rows.length === 0) return '';

  const title = paragraph(run('因公免刷卡上下班時間', { size: 32, bold: true }), {
    align: 'center',
    pageBreakBefore: true,
    spacingAfter: 200
  });
  const info = [
    `編號：#${trip.sequenceNumber || 'N/A'}`,
    `員工編號：${trip.empID}`,
    `姓名：${trip.name}`,
    `目的地：${trip.destination}`,
    `洽辦對象：${trip.contactPerson || '-'}`,
    `出差期間：${toTaipeiString(trip.tripStart)} ~ ${toTaipeiString(trip.tripEnd)}`
  ].map(line => paragraph(run(line), { spacingAfter: 60 })).join('');

  const table =
    `<w:tbl><w:tblPr><w:tblW w:w="${TABLE_WIDTH}" w:type="dxa"/><w:jc w:val="center"/>` +
    `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/></w:tblPr>` +
    `<w:tblGrid>${COLUMNS.map(col => `<w:gridCol w:w="${col.width}"/>`).join('')}</w:tblGrid>` +
    tableRow(COLUMNS.map(col => col.header), { header: true }) +
    rows.map((row, index) => tableRow([
      `第 ${index + 1} 天`,
      formatTripDay(row.date),
      formatClockTime(row.clockIn) || '未登記',
      formatClockTime(row.clockOut) || '未登記'
    ])).join('') +
    `</w:tbl>`;

  // A paragraph after the table keeps the body valid before the final sectPr
  return title + info + paragraph('', { spacingAfter: 60 }) + table + paragraph('', { spacingAfter: 0 });
};

/** Inserts body XML just before the document's final section properties. */
export const appendToDocumentBody = (documentXml: string, bodyXml: string): string => {
  if (!bodyXml) return documentXml;
  const sectPrIndex = documentXml.lastIndexOf('<w:sectPr');
  const insertAt = sectPrIndex >= 0 ? sectPrIndex : documentXml.lastIndexOf('</w:body>');
  if (insertAt < 0) throw new Error('document.xml has no <w:body>');
  return documentXml.slice(0, insertAt) + bodyXml + documentXml.slice(insertAt);
};
