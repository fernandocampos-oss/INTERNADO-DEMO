import type { Content, ContentStack, TDocumentDefinitions } from 'pdfmake/interfaces';
import { BOOKLET_INSTRUCTIONS, BOOKLET_TITLE } from './booklet-content';
import type {
  AnswerKeyItem,
  DocumentQuestion,
  ExamDocumentMetadata,
} from './exam-documents.types';
import { ApiError } from '../http/api-error';

// Use require for pdfmake printer in CommonJS/TS compatibility
const PdfPrinter = require('pdfmake');

const defaultFonts = {
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
};

export class PdfGeneratorService {
  private readonly printer: any;

  constructor() {
    this.printer = new PdfPrinter(defaultFonts);
  }

  private streamToBuffer(pdfDoc: any, timeoutMs = 10000): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
      };

      timer = setTimeout(() => {
        try {
          if (typeof pdfDoc.destroy === 'function') pdfDoc.destroy();
        } catch {}
        reject(new ApiError(504, 'PDF_TIMEOUT', 'La generación del documento PDF ha excedido el tiempo límite'));
      }, timeoutMs);

      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => {
        cleanup();
        resolve(Buffer.concat(chunks));
      });
      pdfDoc.on('error', (err: any) => {
        cleanup();
        reject(err);
      });
      pdfDoc.end();
    });
  }

  async generateCuadernilloPdf(
    metadata: ExamDocumentMetadata,
    questions: DocumentQuestion[],
  ): Promise<Buffer> {
    const pdfDoc = this.printer.createPdfKitDocument(this.buildCuadernilloDefinition(metadata, questions));
    return this.streamToBuffer(pdfDoc);
  }

  buildCuadernilloDefinition(metadata: ExamDocumentMetadata, questions: DocumentQuestion[]): TDocumentDefinitions {
    const content: Content[] = [
      { text: BOOKLET_TITLE, bold: true, fontSize: 14, alignment: 'center', margin: [0, 0, 0, 4] },
    ];
    if (metadata.anio) content.push({ text: `Año ${metadata.anio}`, alignment: 'center', margin: [0, 0, 0, 3] });
    content.push(
      { text: 'INSTRUCCIONES PARA EL POSTULANTE', bold: true, margin: [0, 0, 0, 5] },
      { ul: BOOKLET_INSTRUCTIONS, fontSize: 9, lineHeight: 1.15, margin: [0, 0, 0, 8] },
    );
    let lastCategory: string | undefined;
    for (const q of questions) {
      const block: Content[] = [];
      if (lastCategory !== q.categoriaCodigo) {
        lastCategory = q.categoriaCodigo;
        block.push(
          { text: q.categoriaNombre, bold: true, fontSize: 11, margin: [0, 10, 0, 4] },
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515.28, y2: 0, lineWidth: 0.5 }], margin: [0, 0, 0, 4] },
        );
      }
      block.push({ text: [{ text: `${q.numeroFinal}. `, bold: true }, q.enunciado], margin: [0, 5, 0, 4], lineHeight: 1.15 });
      for (const alt of q.alternativas) {
        block.push({ text: [{ text: `${alt.letra}) `, bold: true }, alt.texto], margin: [16, 1, 0, 2], lineHeight: 1.1 });
      }
      // Category and its first question share the same pagination unit.
      // No unbreakable flag: an oversized question must be allowed to span pages.
      const question: ContentStack & { id: string } = { id: `question-${q.numeroFinal}`, stack: block, margin: [0, 0, 0, 5] };
      content.push(question);
    }
    return {
      info: { title: BOOKLET_TITLE, author: 'EsSalud', subject: 'Cuadernillo de preguntas', keywords: '' },
      defaultStyle: { font: 'Helvetica', fontSize: 10, color: '#000000' },
      pageSize: 'A4', pageMargins: [40, 40, 40, 40], content,
      // pdfmake evaluates the actual layout and retries each break once. A question
      // already at the top can flow across pages without creating an empty page.
      pageBreakBefore: node => Boolean(node.id?.startsWith('question-') && node.pageNumbers.length > 1 && node.startPosition.verticalRatio > 0),
    };
  }

  async generateAnswerKeyPdf(
    metadata: ExamDocumentMetadata,
    items: AnswerKeyItem[],
  ): Promise<Buffer> {
    const content: any[] = [];

    content.push({
      text: 'CLAVE OFICIAL DE RESPUESTAS (SOLUCIONARIO)',
      style: 'headerTitle',
      alignment: 'center',
    });
    content.push({
      text: 'DOCUMENTO ESTRICTAMENTE CONFIDENCIAL - USO EXCLUSIVO SUPERADMINISTRADOR',
      style: 'confidentialWarning',
      alignment: 'center',
    });
    content.push({
      text: `Proceso: ${metadata.procesoCodigo} - ${metadata.procesoNombre} | Modo: B`,
      style: 'headerSubtitle',
      alignment: 'center',
    });
    content.push({
      text: `Total de preguntas: ${metadata.totalPreguntas} | Digest: ${metadata.composicionDigest}`,
      style: 'headerMeta',
      alignment: 'center',
    });

    // Build Table
    const tableBody: any[][] = [
      [
        { text: 'N°', bold: true, fontSize: 9, alignment: 'center', fillColor: '#e2e8f0' },
        { text: 'Categoría', bold: true, fontSize: 9, fillColor: '#e2e8f0' },
        { text: 'Clave', bold: true, fontSize: 9, alignment: 'center', fillColor: '#e2e8f0' },
        { text: 'Posición', bold: true, fontSize: 9, alignment: 'center', fillColor: '#e2e8f0' },
      ],
    ];

    for (const item of items) {
      tableBody.push([
        { text: String(item.numeroFinal), fontSize: 8.5, alignment: 'center' },
        { text: `${item.categoriaCodigo} - ${item.categoriaNombre}`, fontSize: 8.5 },
        { text: item.letra, bold: true, fontSize: 9, alignment: 'center', color: '#0055aa' },
        { text: String(item.posicion), fontSize: 8.5, alignment: 'center' },
      ]);
    }

    content.push({
      margin: [0, 15, 0, 10],
      table: {
        headerRows: 1,
        widths: [35, '*', 50, 50],
        body: tableBody,
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#cbd5e1',
        vLineColor: () => '#cbd5e1',
      },
    });

    const docDefinition = {
      defaultStyle: {
        font: 'Helvetica',
      },
      pageSize: 'A4',
      pageMargins: [40, 40, 40, 45],
      content,
      footer: (currentPage: number, pageCount: number) => {
        return {
          columns: [
            {
              text: `CONFIDENCIAL | Proceso: ${metadata.procesoCodigo}`,
              alignment: 'left',
              fontSize: 7.5,
              color: '#991b1b',
              margin: [40, 0, 0, 0],
            },
            {
              text: `Página ${currentPage} de ${pageCount}`,
              alignment: 'right',
              fontSize: 7.5,
              color: '#666666',
              margin: [0, 0, 40, 0],
            },
          ],
        };
      },
      styles: {
        headerTitle: {
          fontSize: 13,
          bold: true,
          color: '#0f172a',
          margin: [0, 0, 0, 2],
        },
        confidentialWarning: {
          fontSize: 8.5,
          bold: true,
          color: '#b91c1c',
          margin: [0, 0, 0, 4],
        },
        headerSubtitle: {
          fontSize: 9.5,
          bold: true,
          color: '#334155',
          margin: [0, 0, 0, 2],
        },
        headerMeta: {
          fontSize: 8,
          color: '#64748b',
          margin: [0, 0, 0, 4],
        },
      },
    };

    const pdfDoc = this.printer.createPdfKitDocument(docDefinition);
    return this.streamToBuffer(pdfDoc);
  }
}
