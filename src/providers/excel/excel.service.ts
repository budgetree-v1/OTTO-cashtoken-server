import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { CustomHttpException } from 'src/core/exceptions';

export interface ExcelColumn {
  header: string;
  key: string;
  width?: number;
}

@Injectable()
export class ExcelService {
  async generateTemplate(
    sheetName: string,
    columns: ExcelColumn[],
    sampleRows: Record<string, unknown>[] = [],
  ): Promise<Buffer> {
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(sheetName);

      worksheet.columns = columns.map((col) => ({
        header: col.header,
        key: col.key,
        width: col.width ?? 20,
      }));

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' },
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

      for (const row of sampleRows) {
        worksheet.addRow(row);
      }

      return Buffer.from(await workbook.xlsx.writeBuffer());
    } catch (error) {
      throw new CustomHttpException(error.message, error.status || 500);
    }
  }

  /** Rows with any value, by column title, with their row number in Excel. */
  async parseWorkbook(
    buffer: Buffer,
  ): Promise<{ row: number; values: Record<string, string> }[]> {
    try {
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
      } catch {
        throw new CustomHttpException('This is not a valid .xlsx file', 400);
      }

      const worksheet = workbook.worksheets[0];
      if (!worksheet) {
        throw new CustomHttpException('Excel file has no worksheets', 400);
      }

      const headerRow = worksheet.getRow(1);
      const headers: string[] = [];
      headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        headers[colNumber - 1] = this.getCellValue(cell);
      });

      if (!headers.length) {
        throw new CustomHttpException('Excel file has no headers', 400);
      }

      const rows: { row: number; values: Record<string, string> }[] = [];
      worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;

        const rowData: Record<string, string> = {};
        let hasValue = false;

        headers.forEach((header, index) => {
          const cell = row.getCell(index + 1);
          const value = this.getCellValue(cell);
          if (value !== '') hasValue = true;
          rowData[header] = value;
        });

        if (hasValue) rows.push({ row: rowNumber, values: rowData });
      });

      return rows;
    } catch (error) {
      if (error instanceof CustomHttpException) throw error;
      throw new CustomHttpException(error.message, error.status || 500);
    }
  }

  private getCellValue(cell: ExcelJS.Cell): string {
    return this.textOf(cell.value).trim();
  }

  private textOf(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) return value.toISOString();
    if (typeof value !== 'object') return String(value);
    // Links, text with formatting, formulas. Errors like #N/A are empty
    const cell = value as {
      text?: unknown;
      richText?: { text: string }[];
      result?: unknown;
    };
    if (cell.richText) return cell.richText.map(({ text }) => text).join('');
    return this.textOf(cell.text ?? cell.result);
  }

  async generateExcelQRs(
    rows: { name: string; base64Image: string; url?: string ,serialID?:string}[],
  ): Promise<any> {
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('QR Codes');

      // Define columns: Serial Number, Name, URL, and QR Image
      worksheet.columns = [
        { header: 'S.No', key: 'serialNumber', width: 10 },
        { header: 'Serial ID', key: 'serialID', width: 30 },
        { header: 'QR ID', key: 'name', width: 30 },
        { header: 'URL', key: 'url', width: 50 },
        { header: 'QR Image', key: 'image', width: 30 },
      ];
      
      // Set column widths explicitly for image column
      worksheet.getColumn(4).width = 20;

      // Style the header row
      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' },
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

      for (let i = 0; i < rows.length; i++) {
        const rowIndex = i + 2; // Headers in row 1, so start at row 2
        const serialNumber = i + 1;
        
        // Add row with serial number, name, and URL (empty image column)
        worksheet.addRow({
          serialNumber,
          serialID:rows[i].serialID,
          name: rows[i].name,
          url: rows[i].url || '',
          image: '', // Empty for image column
        });

        // Make URL a hyperlink if it exists
        if (rows[i].url) {
          const urlCell = worksheet.getCell(rowIndex, 3);
          urlCell.value = {
            text: rows[i].url,
            hyperlink: rows[i].url,
          };
          urlCell.font = { color: { argb: 'FF0000FF' }, underline: true };
        }

        // Process and add QR image
        try {
          // Clean base64 string
          const base64String = typeof rows[i].base64Image === 'string' 
            ? rows[i].base64Image 
            : rows[i].base64Image.toString();
          
          const cleanedBase64 = base64String.replace(
            /^data:image\/\w+;base64,/,
            '',
          );

          const imageBuffer = Buffer.from(cleanedBase64, 'base64');

          // Verify buffer is valid
          if (!imageBuffer || imageBuffer.length === 0) {
            console.warn(`Invalid image buffer for row ${i + 1}`);
            continue;
          }

          // Add image to workbook
          const imageId = workbook.addImage({
            buffer: imageBuffer as any,
            extension: 'png',
          });

          // Place image in 4th column (col: 3, 0-indexed = column D)
          // ExcelJS uses 0-based indexing for both columns and rows in addImage
          // rowIndex = 2 means Excel row 2, which is 0-indexed row 1
          // So we use rowIndex - 1 for 0-based indexing
          worksheet.addImage(imageId, {
            tl: { col: 3, row: rowIndex - 1 }, // col 3 = column D (4th column)
            ext: { width: 120, height: 120 },
            editAs: 'oneCell',
          });
          
          // Ensure the row is tall enough for the image
          if (worksheet.getRow(rowIndex).height < 90) {
            worksheet.getRow(rowIndex).height = 90;
          }
        } catch (imageError) {
          console.error(`Error adding image for row ${i + 1}:`, imageError);
          // Continue with other rows even if one image fails
        }

        // Set row height and alignment
        worksheet.getRow(rowIndex).height = 80;
        worksheet.getCell(rowIndex, 1).alignment = { vertical: 'middle', horizontal: 'center' }; // Serial Number
        worksheet.getCell(rowIndex, 2).alignment = { vertical: 'middle' }; // QR ID
        worksheet.getCell(rowIndex, 4).alignment = { vertical: 'middle', horizontal: 'center' }; // Image column
      }

      return await workbook.xlsx.writeBuffer();
    } catch (error) {
      console.error('Error generating Excel:', error);
      throw new CustomHttpException(error.message, error.status || 500);
    }
  }
}
