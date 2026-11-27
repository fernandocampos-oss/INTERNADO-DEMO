import {Injectable, inject} from '@angular/core';
import * as JSZip from 'jszip';
import * as fileSaver from 'file-saver';
import {PdfPreguntasService} from './pdf-preguntas.service';

const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const relationshipNamespace = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const drawingNamespace = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const pictureNamespace = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const wordDrawingNamespace = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

@Injectable({providedIn: 'root'})
export class WordCredencialesService {
    private pdfPreguntasService = inject(PdfPreguntasService);

    async generateWordMultiples(dataSource: any[]): Promise<void> {
        const definition: any = this.pdfPreguntasService.getPdfMultiplesDefinition(dataSource);
        const credentials = dataSource.filter(Array.isArray) as any[][];
        const zip = new JSZip();
        const documentRelationships: string[] = [];
        const footerRelationships: string[] = [];
        let imageNumber = 0;
        let drawingNumber = 0;
        const documentImages = new Map<string, {imageName: string; relationshipId: string}>();
        const footerImagesCache = new Map<string, {imageName: string; relationshipId: string}>();

        const addImage = (image: string, width: number, footer: boolean): string => {
            const base64 = image.split(',')[1];
            const images = footer ? footerImagesCache : documentImages;
            let stored = images.get(base64);
            const binary = atob(base64);
            const isPng = binary.charCodeAt(0) === 0x89 && binary.slice(1, 4) === 'PNG';
            const dimensions = this.imageDimensions(binary, isPng);
            const widthEmu = Math.round(width * 12700);
            const heightEmu = Math.round(widthEmu * dimensions.height / dimensions.width);
            if (!stored) {
                imageNumber++;
                const imageName = `image${imageNumber}.${isPng ? 'png' : 'jpeg'}`;
                const relationshipId = `rIdImage${imageNumber}`;
                zip.file(`word/media/${imageName}`, base64, {base64: true});
                const relationship = `<Relationship Id="${relationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${imageName}"/>`;
                (footer ? footerRelationships : documentRelationships).push(relationship);
                stored = {imageName, relationshipId};
                images.set(base64, stored);
            }
            drawingNumber++;
            return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${widthEmu}" cy="${heightEmu}"/><wp:docPr id="${drawingNumber}" name="Imagen ${drawingNumber}"/><a:graphic><a:graphicData uri="${pictureNamespace}"><pic:pic><pic:nvPicPr><pic:cNvPr id="${drawingNumber}" name="${stored.imageName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${stored.relationshipId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${widthEmu}" cy="${heightEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
        };

        const paragraphs: string[] = [];
        credentials.forEach((credential, index) => {
            credential.forEach((node) => {
                if (node.image) {
                    paragraphs.push(this.paragraph(addImage(node.image, node.width || 100, false), node));
                } else if (node.text !== undefined) {
                    const style = definition.styles[node.style] || {};
                    const runs = Array.isArray(node.text) ? node.text : [node.text];
                    const content = runs.map((run: any) => {
                        const fragment = typeof run === 'string' ? {text: run} : run;
                        return this.textRun(String(fragment.text ?? ''), {
                            bold: fragment.bold ?? node.bold ?? style.bold,
                            color: fragment.color ?? node.color ?? style.color,
                            fontSize: fragment.fontSize ?? node.fontSize ?? style.fontSize ?? definition.defaultStyle.fontSize,
                        });
                    }).join('');
                    paragraphs.push(this.paragraph(content, node, style));
                }
            });
            if (index < credentials.length - 1) {
                paragraphs.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
            }
        });

        const footerImages = definition.footer.table.body.flat().filter((node: any) => node && node.image);
        // La segunda imagen del PDF es un relleno en blanco; solo se exporta la visible.
        const footerImage = footerImages[0];
        const footerContent = footerImage ? this.paragraph(addImage(footerImage.image, footerImage.width || 150, true), {alignment: 'center'}) : '<w:p/>';

        zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`);
        zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdDocument" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
        zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${documentRelationships.join('')}<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`);
        zip.file('word/_rels/footer1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${footerRelationships.join('')}</Relationships>`);
        zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="${wordNamespace}" xmlns:r="${relationshipNamespace}" xmlns:wp="${wordDrawingNamespace}" xmlns:a="${drawingNamespace}" xmlns:pic="${pictureNamespace}">${footerContent}</w:ftr>`);
        zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${wordNamespace}" xmlns:r="${relationshipNamespace}" xmlns:wp="${wordDrawingNamespace}" xmlns:a="${drawingNamespace}" xmlns:pic="${pictureNamespace}"><w:body>${paragraphs.join('')}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="500" w:right="500" w:bottom="700" w:left="500" w:header="200" w:footer="200" w:gutter="0"/></w:sectPr></w:body></w:document>`);

        const blob = await zip.generateAsync({type: 'blob', compression: 'DEFLATE'});
        fileSaver.saveAs(blob, 'CredencialesAdjudicacion.docx');
    }

    private paragraph(content: string, node: any, style: any = {}): string {
        const alignment = (node.alignment || style.alignment || 'left') === 'justify' ? 'both' : (node.alignment || style.alignment || 'left');
        const margin = Array.isArray(node.margin) ? node.margin : [0, node.margin || 0, 0, node.margin || 0];
        const before = Math.max(0, Math.round(margin[1] * 20));
        const after = Math.max(0, Math.round(margin[3] * 20));
        return `<w:p><w:pPr><w:jc w:val="${alignment}"/><w:spacing w:before="${before}" w:after="${after}"/></w:pPr>${content}</w:p>`;
    }

    private textRun(text: string, options: {bold?: boolean; color?: string; fontSize?: number}): string {
        const color = options.color === 'red' ? 'FF0000' : (options.color || '000000').replace('#', '').toUpperCase();
        const fontSize = Math.round((options.fontSize || 9) * 2);
        const properties = `<w:rPr>${options.bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${fontSize}"/></w:rPr>`;
        const lines = text.split('\n').map((line, index) => `${index ? '<w:br/>' : ''}<w:t xml:space="preserve">${this.escapeXml(line)}</w:t>`).join('');
        return `<w:r>${properties}${lines}</w:r>`;
    }

    private escapeXml(text: string): string {
        return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    }

    private imageDimensions(binary: string, isPng: boolean): {width: number; height: number} {
        if (isPng) {
            const read32 = (index: number) => ((binary.charCodeAt(index) << 24) | (binary.charCodeAt(index + 1) << 16) | (binary.charCodeAt(index + 2) << 8) | binary.charCodeAt(index + 3)) >>> 0;
            return {width: read32(16), height: read32(20)};
        }
        let position = 2;
        while (position < binary.length) {
            if (binary.charCodeAt(position) !== 0xFF) break;
            const marker = binary.charCodeAt(position + 1);
            const length = (binary.charCodeAt(position + 2) << 8) | binary.charCodeAt(position + 3);
            if ([0xC0, 0xC1, 0xC2, 0xC3].includes(marker)) {
                return {height: (binary.charCodeAt(position + 5) << 8) | binary.charCodeAt(position + 6), width: (binary.charCodeAt(position + 7) << 8) | binary.charCodeAt(position + 8)};
            }
            position += length + 2;
        }
        throw new Error('No se pudieron leer las dimensiones de una imagen de la credencial');
    }
}
