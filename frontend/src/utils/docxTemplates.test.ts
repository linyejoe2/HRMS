import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

const render = (template: string, data: Record<string, string>) => {
  const zip = new PizZip(readFileSync(resolve(__dirname, '../../public/templates', template)));
  const doc = new Docxtemplater(zip, { linebreaks: true, nullGetter: () => '' });
  doc.render(data);
  return doc.getZip().file('word/document.xml')!.asText();
};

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
