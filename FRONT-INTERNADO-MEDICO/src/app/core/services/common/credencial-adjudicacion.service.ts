import {Injectable} from '@angular/core';
import * as JSZip from 'jszip';
import * as fileSaver from 'file-saver';
import * as pdfMake from 'pdfmake/build/pdfmake';
import * as pdfFonts from 'pdfmake/build/vfs_fonts';
import {ResContenidoExcelDataApproved} from '@core/models/approved/approved';

(pdfMake as any).vfs = pdfFonts.pdfMake.vfs;

const ASSET_BASE = 'assets/images/credencial-referencia/';
const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PROCESS_YEAR = '2027';
const LEGAL_FOOTER = '';
const MOTTO = '“Decenio de la Igualdad de Oportunidades para Mujeres y Hombres”\n"Año de la Esperanza y el Fortalecimiento de la Democracia"';

interface Credencial {
    nombre: string;
    universidad: string;
    dni: string;
    establecimiento: string;
    red: string;
    nota: string;
    fecha: string;
}

@Injectable({providedIn: 'root'})
export class CredencialAdjudicacionService {
    private readonly assetUrl = (name: string): string => new URL(ASSET_BASE + name, document.baseURI).toString();

    async generarWord(personas: ResContenidoExcelDataApproved[], sede: string): Promise<void> {
        const credenciales = this.prepare(personas, sede);
        const response = await fetch(this.assetUrl('formato.docx'), {cache: 'no-store'});
        if (!response.ok) throw new Error('No se pudo cargar el formato de la credencial');
        const zip = await new JSZip().loadAsync(await response.arrayBuffer());
        const documentPart = zip.file('word/document.xml');
        const headerPart = zip.file('word/header1.xml');
        if (!documentPart || !headerPart) throw new Error('El formato Word está incompleto');

        const xml = new DOMParser().parseFromString(await documentPart.async('text'), 'application/xml');
        if (xml.getElementsByTagName('parsererror').length) throw new Error('El formato Word no es válido');
        if (!xml.documentElement.textContent?.includes('{{NOMBRE}}') ||
            !xml.documentElement.textContent?.includes('{{TEXTO_INICIAL}}')) {
            throw new Error('Faltan los campos variables del formato Word');
        }
        const body = xml.getElementsByTagNameNS(WORD_NS, 'body')[0];
        const original = Array.from(body.childNodes).filter(node =>
            node.nodeType === Node.ELEMENT_NODE && (node as Element).localName !== 'sectPr');
        const section = Array.from(body.childNodes).find(node =>
            node.nodeType === Node.ELEMENT_NODE && (node as Element).localName === 'sectPr');
        if (!section) throw new Error('Falta la configuración de página del formato Word');

        while (body.firstChild) body.removeChild(body.firstChild);
        credenciales.forEach((credential, index) => {
            if (index) {
                const pageBreak = xml.createElementNS(WORD_NS, 'w:p');
                const run = xml.createElementNS(WORD_NS, 'w:r');
                const br = xml.createElementNS(WORD_NS, 'w:br');
                br.setAttributeNS(WORD_NS, 'w:type', 'page');
                run.appendChild(br);
                pageBreak.appendChild(run);
                body.appendChild(pageBreak);
            }
            original.forEach(node => {
                const copy = node.cloneNode(true);
                this.fillWordParagraph(copy as Element, credential);
                body.appendChild(copy);
            });
        });
        body.appendChild(section.cloneNode(true));
        zip.file('word/document.xml', new XMLSerializer().serializeToString(xml));

        const headerXml = new DOMParser().parseFromString(await headerPart.async('text'), 'application/xml');
        const headerParagraphs = Array.from(headerXml.getElementsByTagNameNS(WORD_NS, 'p'));
        headerParagraphs.forEach(paragraph => {
            Array.from(paragraph.getElementsByTagNameNS(WORD_NS, 't')).forEach(node => {
                if (node.textContent?.includes('Decenio de la Igualdad')) {
                    node.textContent = MOTTO.replace('\n', ' ');
                }
            });
        });
        zip.file('word/header1.xml', new XMLSerializer().serializeToString(headerXml));

        const blob = await zip.generateAsync({type: 'blob', compression: 'DEFLATE'});
        fileSaver.saveAs(blob, 'CredencialesAdjudicacion.docx');
    }

    async generarPdf(personas: ResContenidoExcelDataApproved[], sede: string): Promise<void> {
        const credenciales = this.prepare(personas, sede);
        const [logo, contacto, firma] = await Promise.all([
            this.imageData('image1.jpeg'), this.imageData('image5.jpeg'), this.imageData('firma.png')
        ]);
        const content: any[] = [];
        credenciales.forEach((credential, index) => {
            content.push({
                stack: [
                    {text: `PROGRAMA DE INTERNADO MEDICO ESSALUD ${PROCESS_YEAR}\nCREDENCIAL DE ADJUDICACIÓN`, style: 'title'},
                    {text: 'Por medio de la presente, se acredita al(la) Señor(ita):', style: 'introduction'},
                    {text: credential.nombre, style: 'name'},
                    {text: [
                        `Alumno(a) de la ${credential.universidad} con DNI N.º ${credential.dni} quien adjudicó una vacante, en el `,
                        {text: credential.establecimiento, bold: true},
                        ' de la ', {text: credential.red, bold: true},
                        `, con una nota de ${credential.nota}, en el proceso de selección del Programa de Internado Médico ESSALUD ${PROCESS_YEAR}.`
                    ], style: 'body'},
                    {text: 'Se expide la presente, para conocimiento y fines pertinentes.', style: 'closing'},
                    {text: credential.fecha, style: 'date'},
                    {image: firma, width: 200, alignment: 'center', margin: [0, 40, 0, 0]}
                ],
                pageBreak: index ? 'before' : undefined
            });
        });
        const definition: any = {
            pageSize: 'A4',
            pageMargins: [57, 135, 57, 133],
            header: {
                columns: [
                    {image: logo, width: 80},
                    {text: MOTTO, fontSize: 10, alignment: 'center', margin: [0, 28, 0, 0]},
                    {text: '', width: 80}
                ],
                margin: [57, 33, 57, 0]
            },
            footer: {
                stack: [
                    {text: LEGAL_FOOTER, fontSize: 9, color: '#6c757d', alignment: 'justify', margin: [0, 0, 0, 10]},
                    {image: contacto, width: 165}
                ],
                margin: [57, 40, 57, 0]
            },
            content,
            defaultStyle: {font: 'Roboto', color: '#000000'},
            styles: {
                title: {fontSize: 18, bold: true, alignment: 'center', lineHeight: 1.1, margin: [0, 20, 0, 32]},
                introduction: {fontSize: 16, alignment: 'center', margin: [0, 0, 0, 35]},
                name: {fontSize: 17, bold: true, alignment: 'center', margin: [0, 0, 0, 32]},
                body: {fontSize: 14, alignment: 'justify', lineHeight: 1.2, margin: [0, 0, 0, 16]},
                closing: {fontSize: 14, alignment: 'justify', margin: [0, 0, 0, 26]},
                date: {fontSize: 13, alignment: 'right', margin: [0, 0, 0, 8]}
            }
        };
        (pdfMake as any).createPdf(definition).download('CredencialesAdjudicacion.pdf');
    }

    private prepare(personas: ResContenidoExcelDataApproved[], sede: string): Credencial[] {
        const credenciales = personas.filter(persona => persona.estado && persona.ipress != null);
        if (!credenciales.length) throw new Error('No hay adjudicados con establecimiento para generar credenciales');
        return credenciales.map(persona => ({
            nombre: String(persona.nombre || '').trim(),
            universidad: String(persona.universidad || '').trim(),
            dni: String(persona.dni || '').trim(),
            establecimiento: `${persona.nivelDescripcion || ''} ${persona.ipress || ''}`.trim(),
            red: this.redName(persona.red),
            nota: Number(persona.puntaje).toFixed(3),
            fecha: this.formattedDate(persona.sedeNombre || sede)
        }));
    }

    private redName(value: string): string {
        const red = String(value || '').trim().replace(/^red\s+/i, '');
        return /^(asistencial|prestacional)\b/i.test(red) ? `Red ${red}` : `Red Asistencial ${red}`;
    }

    private formattedDate(sede: string): string {
        const date = new Date();
        const day = String(date.getDate()).padStart(2, '0');
        const month = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
            'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'][date.getMonth()];
        return `${sede}, ${day} de ${month} de ${date.getFullYear()}`;
    }

    private fillWordParagraph(paragraph: Element, credential: Credencial): void {
        const text = paragraph.textContent || '';
        if (text.includes('{{ANIO}}')) {
            Array.from(paragraph.getElementsByTagNameNS(WORD_NS, 't')).forEach(node => {
                node.textContent = (node.textContent || '').replace('{{ANIO}}', PROCESS_YEAR);
            });
        } else if (text.includes('{{NOMBRE}}')) {
            this.replaceText(paragraph, credential.nombre);
        } else if (text.includes('{{TEXTO_INICIAL}}')) {
            const runs = Array.from(paragraph.getElementsByTagNameNS(WORD_NS, 'r'));
            const fragments = [
                `Alumno(a) de la ${credential.universidad} con DNI N.º ${credential.dni} quien adjudicó una vacante, en el `,
                credential.establecimiento, ' de la ', credential.red,
                `, con una nota de ${credential.nota}, en el proceso de selección del Programa de Internado Médico ESSALUD ${PROCESS_YEAR}.`
            ];
            runs.forEach((run, index) => this.replaceText(run, fragments[index] || ''));
        } else if (text.includes('{{FECHA}}')) {
            this.replaceText(paragraph, credential.fecha);
        }
    }

    private replaceText(element: Element, value: string): void {
        const nodes = Array.from(element.getElementsByTagNameNS(WORD_NS, 't'));
        nodes.forEach((node, index) => {
            node.textContent = index === 0 ? value : '';
            node.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        });
    }

    private async imageData(name: string): Promise<string> {
        const response = await fetch(this.assetUrl(name));
        if (!response.ok) throw new Error(`No se pudo cargar ${name}`);
        const blob = await response.blob();
        return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    }
}
