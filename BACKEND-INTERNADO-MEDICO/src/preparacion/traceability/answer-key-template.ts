import * as XLSX from 'xlsx';

export interface AnswerTemplateRow {
  numeroFinal: number;
  especialidad: string;
  universidad: string;
  archivo: string;
  codigoSnapshot: string;
  preguntaId: string;
  versionId: string;
  loteId: string;
  versionPregunta: number;
  versionLote: number;
  archivoHash: string;
  enunciado: string;
  esReemplazo: boolean;
}

// No answer field exists in this input contract. Only the external copy is completed.
export function buildAnswerKeyTemplate(year: number, rows: AnswerTemplateRow[]): Buffer {
  for (const row of rows) {
    if (typeof row.numeroFinal !== 'number' || !Number.isInteger(row.numeroFinal) || row.numeroFinal <= 0) {
      throw new Error('El número final debe ser un entero positivo');
    }
  }
  const safe = (value: string | number): string | number =>
    typeof value === 'string' && /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
  const header = ['N.º EXAMEN', 'ESPECIALIDAD', 'UNIVERSIDAD', 'ARCHIVO DE ORIGEN', 'REFERENCIA DE ORIGEN',
    'LOTE / VERSIÓN', 'ENUNCIADO DE APOYO', 'RESPUESTA CORRECTA'];
  const data: Array<Array<string | number>> = [
    ['EXAMEN NACIONAL DE INTERNADO MÉDICO'],
    ['PLANTILLA PARA ELABORACIÓN DE CLAVE DE RESPUESTAS'],
    [`Año ${year}`], ['USO RESTRINGIDO'],
    ['Esta plantilla no contiene ni almacena las respuestas correctas. Complete la columna «Respuesta Correcta» con la documentación externa. El archivo completado no debe reimportarse al sistema.'],
    ['La referencia Pnn corresponde a la secuencia importada cuando el archivo de origen no proporcionó un código original. Verifique también archivo, especialidad, universidad y enunciado.'],
    [], [], header,
    ...rows.map(row => [row.numeroFinal, row.especialidad, row.universidad, row.archivo, row.codigoSnapshot,
      `Lote v${row.versionLote}`, row.enunciado, ''].map(safe)),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(data);
  sheet['!cols'] = [12, 28, 34, 42, 25, 18, 75, 22].map(wch => ({ wch }));
  sheet['!merges'] = [0, 1, 2, 3, 4, 5].map(r => ({ s: { r, c: 0 }, e: { r, c: 7 } }));
  sheet['!autofilter'] = { ref: `A9:H${9 + rows.length}` };
  sheet['!rows'] = data.map((_, index) => ({ hpt: index === 4 || index === 5 ? 36 : index >= 9 ? 75 : 28 }));
  const technicalHeader = ['N.º Final', 'Código Snapshot', 'ID de Pregunta', 'ID de Versión', 'ID de Lote',
    'Versión de Pregunta', 'Versión del Lote', 'Hash SHA-256 del Archivo', 'Archivo de Origen', 'Universidad', 'Especialidad', 'Es Reemplazo'];
  const technical = XLSX.utils.aoa_to_sheet([technicalHeader, ...rows.map(row => [
    row.numeroFinal, row.codigoSnapshot, row.preguntaId, row.versionId, row.loteId, row.versionPregunta,
    row.versionLote, row.archivoHash, row.archivo, row.universidad, row.especialidad, row.esReemplazo ? 'Sí' : 'No',
  ].map(safe))]);
  technical['!cols'] = [12, 30, 38, 38, 38, 20, 20, 66, 42, 34, 28, 16].map(wch => ({ wch }));
  technical['!autofilter'] = { ref: `A1:L${rows.length + 1}` };
  const workbook = XLSX.utils.book_new();
  workbook.Props = { Title: 'Plantilla para elaboración de clave de respuestas', Author: 'EsSalud' };
  XLSX.utils.book_append_sheet(workbook, sheet, 'Plantilla de Clave');
  XLSX.utils.book_append_sheet(workbook, technical, 'Referencia Técnica');

  // SheetJS CE writes content/widths/filters but not freeze panes, validation or cell styles.
  // Add standard OOXML parts using its bundled ZIP implementation; no second dependency.
  const zip = XLSX.CFB.read(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' });
  const replace = (path: string, transform: (xml: string) => string): void => {
    const entry = XLSX.CFB.find(zip, '/' + path);
    if (!entry) throw new Error('Missing workbook part');
    entry.content = Buffer.from(transform(Buffer.from(entry.content).toString('utf8')), 'utf8');
    entry.size = entry.content.length;
  };
  for (const [index, freeze] of [[1, 9], [2, 1]]) {
    replace(`xl/worksheets/sheet${index}.xml`, xml => {
      xml = xml.replace(/<sheetViews>[\s\S]*?<\/sheetViews>/, `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${freeze}" topLeftCell="A${freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freeze + 1}" sqref="A${freeze + 1}"/></sheetView></sheetViews>`);
      xml = xml.replace(/<c r="([A-Z]+)(\d+)"([^>]*)>/g, (_match, col: string, row: string, attrs: string) => {
        const r = Number(row);
        const style = r === freeze ? 2 : index === 1 && r <= 4 ? 1 : index === 1 && r < 9 ? 5 : index === 1 && col === 'H' ? 4 : 3;
        return `<c r="${col}${row}" s="${style}"${attrs.replace(/ s="\d+"/, '')}>`;
      });
      const validation = index === 1 && rows.length ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorStyle="stop" errorTitle="Respuesta no válida" error="Seleccione A, B, C, D o E; también puede dejar la celda vacía." sqref="H10:H${9 + rows.length}"><formula1>"A,B,C,D,E"</formula1></dataValidation></dataValidations>` : '';
      return xml.replace(/<ignoredErrors>[\s\S]*?<\/ignoredErrors>/, '')
        .replace('</worksheet>', `${validation}<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`);
    });
  }
  replace('xl/styles.xml', () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF3CD"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  return Buffer.from(XLSX.CFB.write(zip, { type: 'buffer', fileType: 'zip', compression: true }));
}
