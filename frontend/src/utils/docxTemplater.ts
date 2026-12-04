import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';

// Shared docxtemplater setup for every DOCX form.
// docxtemplater's default nullGetter prints the literal text "undefined" for a tag
// whose value is missing (e.g. an optional 洽辦對象 left blank), so missing values
// render as an empty cell instead.
export const DOCX_TEMPLATER_OPTIONS = {
  linebreaks: true,
  nullGetter: () => ''
};

export const createDocxTemplater = (zip: PizZip): Docxtemplater => new Docxtemplater(zip, DOCX_TEMPLATER_OPTIONS);
