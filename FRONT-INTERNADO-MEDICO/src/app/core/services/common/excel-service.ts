import {Injectable} from '@angular/core';
import * as fs from 'file-saver';
import * as ExcelProper from 'exceljs';
@Injectable({
    providedIn: 'root',
})
export class ExcelService {
    constructor() {
    }
    public async generateExcel(title: string, header: any, data: any) {
        const workbook: ExcelProper.Workbook = new ExcelProper.Workbook();
        const worksheet = workbook.addWorksheet('Reporte Excel');
        worksheet.mergeCells(`A1:${abcTitle[header.length - 1]}1`);
        const row = worksheet.getRow(1);
        row.getCell(1).value = title;
        row.font = {italic: true, family: 4, size: 16, underline: 'double', bold: true,};
        row.alignment = {horizontal: 'center'};
        const rowHeader = worksheet.addRow(header);
        rowHeader.font = {bold: true};
        data.forEach((d: any) => {
            worksheet.addRow(d);
            worksheet.getColumn(2).width = 40;
            worksheet.getColumn(3).width = 40;
            worksheet.getColumn(4).width = 10;
            worksheet.getColumn(5).width = 40;
            worksheet.getColumn(6).width = 20;

        });
        await workbook.xlsx.writeBuffer().then((data: any) => {
            const blob = new Blob([data], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
            fs.saveAs(blob, 'ReporteEtudiantes.xlsx');
        });
    }
}
export const abcTitle: any = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'
];

