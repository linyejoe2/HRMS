import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { createDocxTemplater } from './docxTemplater';

// Rendered with the same docxtemplater setup the download code uses
const render = (template: string, data: Record<string, unknown>) => {
  const zip = new PizZip(readFileSync(resolve(__dirname, '../../public/templates', template)));
  const doc = createDocxTemplater(zip);
  doc.render(data);
  return doc.getZip().file('word/document.xml')!.asText();
};

const visibleText = (xml: string) => xml.replace(/<[^>]+>/g, '');

describe('missing values', () => {
  it.each(['leaveRequest.docx', 'postClockRequest.docx', 'businessTripRequest.docx', 'officialBusiness.docx'])(
    '%s renders blanks, never the text "undefined"',
    (template) => {
      expect(visibleText(render(template, {}))).not.toMatch(/undefined|null/);
    }
  );

  it('leaves 洽辦對象 blank when the business trip has no contact person', () => {
    const text = visibleText(render('businessTripRequest.docx', {
      name: '王小明',
      destination: '台北',
      contactPerson: undefined,
      purpose: '拜訪客戶'
    }));
    expect(text).toContain('台北');
    expect(text).toContain('拜訪客戶');
    expect(text).not.toContain('undefined');
  });

  it('needs the shared setup: plain docxtemplater prints "undefined" for a missing tag', () => {
    const zip = new PizZip(readFileSync(resolve(__dirname, '../../public/templates/businessTripRequest.docx')));
    const doc = new Docxtemplater(zip, { linebreaks: true });
    doc.render({ contactPerson: undefined });
    expect(visibleText(doc.getZip().file('word/document.xml')!.asText())).toContain('undefined');
  });
});

const signature = (name: string) => `${name}\n2026/12/03 10:30`;

describe.each([
  ['leaveRequest.docx', { substituteName: signature('李代理') }],
  ['postClockRequest.docx', { witnessName: signature('張證明') }],
  ['businessTripRequest.docx', {}],
  ['officialBusiness.docx', {}]
])('%s signature fields', (template, extra: Record<string, string>) => {
  const xml = render(template, {
    managerName: signature('陳經理'),
    hrName: signature('林人事'),
    ...extra
  });

  it('fills the manager and HR cells', () => {
    expect(xml).toContain('陳經理');
    expect(xml).toContain('林人事');
  });

  it('renders the signing time on its own line', () => {
    const signers = ['陳經理', '林人事', ...Object.values(extra).map(v => v.split('\n')[0])];
    for (const name of signers) {
      expect(xml).toMatch(new RegExp(`${name}</w:t>.*?<w:br/>.*?2026/12/03 10:30`));
    }
  });

  it('leaves no unrendered signature placeholders', () => {
    expect(xml).not.toMatch(/\{(managerName|hrName|substituteName|witnessName)\}/);
  });
});
