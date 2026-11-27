import { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } from 'docx';
import type { DocumentQuestion, ExamDocumentMetadata } from './exam-documents.types';
import { BOOKLET_INSTRUCTIONS, BOOKLET_TITLE } from './booklet-content';

export class DocxGeneratorService {
  async generateCuadernilloDocx(metadata: ExamDocumentMetadata, questions: DocumentQuestion[]): Promise<Buffer> {
    const children: Paragraph[] = [
      new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true,
        children: [new TextRun({ text: BOOKLET_TITLE, bold: true, size: 28 })] }),
    ];
    if (metadata.anio) children.push(new Paragraph({ text: `Año ${metadata.anio}`, alignment: AlignmentType.CENTER, keepNext: true }));
    children.push(
      new Paragraph({ children: [new TextRun({ text: 'INSTRUCCIONES PARA EL POSTULANTE', bold: true })], keepNext: true }),
      ...BOOKLET_INSTRUCTIONS.map(text => new Paragraph({ text, bullet: { level: 0 }, spacing: { after: 40 } })),
    );
    let lastCategory: string | undefined;
    for (const q of questions) {
      if (lastCategory !== q.categoriaCodigo) {
        lastCategory = q.categoriaCodigo;
        children.push(new Paragraph({
          children: [new TextRun({ text: q.categoriaNombre, bold: true, size: 22 })],
          spacing: { before: 180, after: 80 }, keepNext: true, keepLines: true,
          border: { bottom: { color: '000000', style: BorderStyle.SINGLE, size: 4, space: 4 } },
        }));
      }
      // Word keeps this chain together when it fits; oversized questions can flow naturally.
      children.push(new Paragraph({
        children: [new TextRun({ text: `${q.numeroFinal}. `, bold: true }), new TextRun(q.enunciado)],
        spacing: { before: 80, after: 60 }, keepNext: q.alternativas.length > 0, keepLines: true,
      }));
      q.alternativas.forEach((alt, index) => children.push(new Paragraph({
        children: [new TextRun({ text: `${alt.letra}) `, bold: true }), new TextRun(alt.texto)],
        indent: { left: 320 }, spacing: { after: 40 }, keepLines: true,
        keepNext: index < q.alternativas.length - 1,
      })));
    }
    return Packer.toBuffer(new Document({
      creator: 'EsSalud', title: BOOKLET_TITLE, description: '', lastModifiedBy: 'EsSalud',
      styles: { default: { document: { run: { font: 'Arial', size: 20, color: '000000' } } } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 800, bottom: 800, left: 800, right: 800 } } }, children }],
    }));
  }
}
