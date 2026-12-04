import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { appendToDocumentBody, buildClockTimesPageXml } from './docxClockTimesPage';
import { BusinessTripRequest } from '../types';

const tpe = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+08:00`).toISOString();

// Fri 2026-12-04 10:00 → Mon 2026-12-07 15:00 (Taipei)
const trip = (overrides: Partial<BusinessTripRequest> = {}): BusinessTripRequest => ({
  sequenceNumber: 12,
  empID: 'E001',
  name: '王小明',
  department: 'D1',
  destination: '台北',
  contactPerson: '陳先生',
  purpose: '拜訪',
  tripStart: tpe('2026-12-04', '10:00'),
  tripEnd: tpe('2026-12-07', '15:00'),
  status: 'approved',
  managerApproveStatus: 'approved',
  clockTimesRegistered: true,
  clockTimes: [
    { date: tpe('2026-12-04', '00:00'), clockIn: tpe('2026-12-04', '10:00') },
    { date: tpe('2026-12-07', '00:00'), clockIn: tpe('2026-12-07', '08:30'), clockOut: tpe('2026-12-07', '15:00') }
  ],
  ...overrides
});

const texts = (xml: string) => [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m => m[1]);
const tableRows = (xml: string) =>
  [...xml.matchAll(/<w:tr>(.*?)<\/w:tr>/g)].map(m => texts(m[1]));

// Every opened w:* element is closed in order (well-formedness of the generated markup)
const isBalanced = (xml: string) => {
  const stack: string[] = [];
  for (const [, close, name, selfClose] of xml.matchAll(/<(\/?)(w:[A-Za-z]+)[^>]*?(\/?)>/g)) {
    if (selfClose) continue;
    if (!close) stack.push(name);
    else if (stack.pop() !== name) return false;
  }
  return stack.length === 0;
};

describe('buildClockTimesPageXml', () => {
  it('starts a new page with the title and trip info', () => {
    const xml = buildClockTimesPageXml(trip());
    expect(xml.indexOf('<w:pageBreakBefore/>')).toBeLessThan(xml.indexOf('因公免刷卡上下班時間'));
    const lines = texts(xml);
    expect(lines.slice(1, 6)).toEqual(['編號：#12', '員工編號：E001', '姓名：王小明', '目的地：台北', '洽辦對象：陳先生']);
    expect(lines[6]).toMatch(/^出差期間：/);
  });

  it('lists every trip day with 未登記 for missing sides, under a repeating header row', () => {
    const xml = buildClockTimesPageXml(trip());
    expect(tableRows(xml)).toEqual([
      ['天數', '日期', '上班時間', '下班時間'],
      ['第 1 天', '2026/12/04（五）', '10:00', '未登記'],
      ['第 2 天', '2026/12/05（六）', '未登記', '未登記'],
      ['第 3 天', '2026/12/06（日）', '未登記', '未登記'],
      ['第 4 天', '2026/12/07（一）', '08:30', '15:00']
    ]);
    expect(xml.match(/<w:tblHeader\/>/g)).toHaveLength(1);
  });

  it('lists only recorded entries for a legacy trip, and nothing when none were recorded', () => {
    const legacy = trip({
      clockTimesRegistered: undefined,
      clockTimes: [{ clockIn: tpe('2026-12-04', '10:00'), clockOut: tpe('2026-12-04', '17:20') }]
    });
    expect(tableRows(buildClockTimesPageXml(legacy)).slice(1)).toEqual([['第 1 天', '2026/12/04（五）', '10:00', '17:20']]);
    expect(buildClockTimesPageXml(trip({ clockTimesRegistered: undefined, clockTimes: [] }))).toBe('');
  });

  it('leaves 洽辦對象 blank when there is no contact person', () => {
    const lines = texts(buildClockTimesPageXml(trip({ contactPerson: undefined })));
    expect(lines).toContain('洽辦對象：');
    expect(lines.join('')).not.toContain('undefined');
  });

  it('escapes user text and produces balanced markup', () => {
    const xml = buildClockTimesPageXml(trip({ destination: 'R&D <台中>', contactPerson: '"王"' }));
    expect(xml).toContain('目的地：R&amp;D &lt;台中&gt;</w:t>');
    expect(xml).toContain('洽辦對象：&quot;王&quot;</w:t>');
    expect(isBalanced(xml)).toBe(true);
  });
});

describe('appendToDocumentBody', () => {
  it('inserts before the final sectPr', () => {
    const doc = '<w:document><w:body><w:p/><w:sectPr><w:pgSz/></w:sectPr></w:body></w:document>';
    expect(appendToDocumentBody(doc, '<w:p>X</w:p>')).toBe(
      '<w:document><w:body><w:p/><w:p>X</w:p><w:sectPr><w:pgSz/></w:sectPr></w:body></w:document>'
    );
  });

  it('falls back to the end of the body, and is a no-op for empty content', () => {
    expect(appendToDocumentBody('<w:body><w:p/></w:body>', '<w:p>X</w:p>')).toBe('<w:body><w:p/><w:p>X</w:p></w:body>');
    expect(appendToDocumentBody('<w:body/>', '')).toBe('<w:body/>');
  });

  it('yields a valid document from the real business-trip template', () => {
    const zip = new PizZip(readFileSync(resolve(__dirname, '../../public/templates/businessTripRequest.docx')));
    const doc = new Docxtemplater(zip, { linebreaks: true, nullGetter: () => '' });
    doc.render({});
    const rendered = doc.getZip();
    const original = rendered.file('word/document.xml')!.asText();
    rendered.file('word/document.xml', appendToDocumentBody(original, buildClockTimesPageXml(trip())));

    const out = rendered.generate({ type: 'nodebuffer' });
    const xml = new PizZip(out).file('word/document.xml')!.asText();

    // page 1 untouched, page 2 appended, section properties still close the body
    expect(xml.startsWith(original.slice(0, original.lastIndexOf('<w:sectPr')))).toBe(true);
    expect(xml).toMatch(/因公免刷卡上下班時間.*<\/w:tbl><w:p>.*?<\/w:p><w:sectPr[^>]*>.*<\/w:sectPr><\/w:body><\/w:document>$/);
    expect(isBalanced(xml.slice(xml.indexOf('<w:body>'), xml.indexOf('</w:document>')))).toBe(true);
    // re-parsing with docxtemplater (xmldom) fails on malformed XML
    expect(() => new Docxtemplater(new PizZip(out), { linebreaks: true }).render({})).not.toThrow();
  });
});
