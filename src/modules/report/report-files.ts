import * as ExcelJS from 'exceljs';
import * as PDFDocument from 'pdfkit';
import { Cell, Format, Table } from './report-tables';

export interface Report {
  title: string;
  /** Label and value: period, filters, generation date, verified totals */
  details: [string, string][];
  tables: Table[];
}

const IST = 5.5 * 3_600_000;
const EMPTY = 'N/A';
const shown = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
export const formatDate = (value: Date) => shown.format(new Date(value));

const isAmount = (format: Format) =>
  format === 'amount' || format === 'percent';
const thousands = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// ---------------------------------------------------------------- Excel

const EXCEL_FORMATS: Record<Format, string> = {
  text: '@',
  number: 'General',
  count: '#,##0',
  amount: '#,##0.00',
  percent: '0.00',
  date: 'dd-mmm-yyyy hh:mm AM/PM',
};
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE3F3EB' },
};

export async function toExcel(report: Report): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const about = book.addWorksheet('About');
  about.columns = [{ width: 24 }, { width: 100 }];
  about.addRow([report.title]).font = { bold: true, size: 14 };
  report.details.forEach((detail) => {
    about.addRow(detail).getCell(1).font = { bold: true };
  });
  about.addRow([]);
  about.addRow(['Sheet', 'Notes']).font = { bold: true };

  const names = new Set(['About']);
  for (const table of report.tables) {
    let name = table.title.slice(0, 31).trim();
    for (let n = 2; names.has(name); n++) name = `${name.slice(0, 28)} ${n}`;
    names.add(name);
    about.addRow([name, table.note ?? '']);

    const sheet = book.addWorksheet(name, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = table.columns.map(({ header, format, width }) => ({
      header,
      width: Math.max(header.length + 3, Math.round(width * 18)),
      style: { numFmt: EXCEL_FORMATS[format] },
    }));
    const header = sheet.getRow(1);
    header.font = { bold: true };
    header.eachCell((cell) => (cell.fill = HEADER_FILL));
    const add = (cells: Cell[], blank: string | null) =>
      sheet.addRow(
        cells.map((cell) =>
          cell instanceof Date
            ? // Excel has no time zones: store the Indian clock time
              new Date(cell.getTime() + IST)
            : (cell ?? blank),
        ),
      );
    table.rows.forEach((row) => add(row.cells, EMPTY));
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: table.rows.length + 1, column: table.columns.length },
    };
    if (table.totals) add(table.totals, null).font = { bold: true };
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

// ------------------------------------------------------------------ CSV

function csvCell(cell: Cell, format: Format): string {
  if (cell === null) return '';
  if (cell instanceof Date) {
    // 2026-12-30 07:50:12 is read as a date in every locale
    return new Date(cell.getTime() + IST)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');
  }
  if (typeof cell === 'number') {
    return isAmount(format) ? cell.toFixed(2) : String(cell);
  }
  let text = String(cell);
  // Customers type their own name: Excel must not run it as a formula
  if (/^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text)))
    text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(report: Report): Buffer {
  const text = (value: string) => csvCell(value, 'text');
  const lines = [
    text(report.title),
    ...report.details.map(([label, value]) => `${text(label)},${text(value)}`),
  ];
  for (const table of report.tables) {
    const line = (cells: Cell[]) =>
      cells.map((cell, i) => csvCell(cell, table.columns[i].format)).join(',');
    lines.push('', text(table.title));
    if (table.note) lines.push(text(table.note));
    lines.push(table.columns.map((column) => text(column.header)).join(','));
    for (const row of table.rows) lines.push(line(row.cells));
    if (table.totals) lines.push(line(table.totals));
  }
  // The byte order mark makes Excel read Indian scripts correctly
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

// ------------------------------------------------------------------ PDF

// Hind has ₹, Latin and Devanagari; the built-in PDF fonts have only Latin
const REGULAR = require.resolve(
  '@expo-google-fonts/hind/400Regular/Hind_400Regular.ttf',
);
const BOLD = require.resolve(
  '@expo-google-fonts/hind/600SemiBold/Hind_600SemiBold.ttf',
);
const MARGIN = 28;
const PADDING = 3;
const SIZE = 7;

function pdfCell(cell: Cell, format: Format): string {
  if (cell === null) return '';
  if (cell instanceof Date) return formatDate(cell);
  if (typeof cell === 'number') {
    return isAmount(format) ? money.format(cell) : thousands.format(cell);
  }
  return String(cell);
}

export async function toPdf(report: Report): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A3',
    layout: 'landscape',
    margin: MARGIN,
    info: { Title: report.title },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<void>((resolve, reject) => {
    doc.on('end', resolve);
    doc.on('error', reject);
  });
  doc.registerFont('regular', REGULAR).registerFont('bold', BOLD);

  const width = doc.page.width - 2 * MARGIN;
  const bottom = doc.page.height - MARGIN - 14;
  let pages = 0;
  const footer = () => {
    pages++;
    // Outside the margin, where text would otherwise start a new page
    doc.page.margins.bottom = 0;
    doc.font('regular').fontSize(SIZE).fillColor('#667');
    doc.text(
      `${report.title} · Page ${pages}`,
      MARGIN,
      doc.page.height - MARGIN,
      {
        width,
        align: 'right',
        lineBreak: false,
      },
    );
    doc.page.margins.bottom = MARGIN;
    doc.fillColor('#111');
  };
  footer();
  let y = MARGIN;
  const newPage = () => {
    doc.addPage();
    footer();
    y = MARGIN;
  };
  const paragraph = (text: string, font: string, size: number, gap = 4) => {
    doc.font(font).fontSize(size);
    const height = doc.heightOfString(text, { width });
    if (y + height > bottom) newPage();
    doc.font(font).fontSize(size).text(text, MARGIN, y, { width });
    y += height + gap;
  };

  paragraph(report.title, 'bold', 18, 6);
  report.details.forEach(([label, value]) =>
    paragraph(`${label}: ${value}`, 'regular', 9, 1),
  );

  for (const table of report.tables) {
    const { columns } = table;
    const weight = columns.reduce((sum, column) => sum + column.width, 0);
    const widths = columns.map((column) => (column.width / weight) * width);

    const draw = (texts: string[], font: string, fill?: string) => {
      doc.font(font).fontSize(SIZE);
      const line = doc.currentLineHeight();
      const height =
        2 * PADDING +
        Math.max(
          line,
          ...texts.map((text, i) => {
            const room = widths[i] - 2 * PADDING;
            // Measuring wrapped text is slow and rarely needed
            return doc.widthOfString(text) <= room
              ? line
              : doc.heightOfString(text, { width: room });
          }),
        );
      if (y + height > bottom) {
        newPage();
        if (!fill) header();
        doc.font(font).fontSize(SIZE);
      }
      if (fill) doc.rect(MARGIN, y, width, height).fill(fill).fillColor('#111');
      let x = MARGIN;
      texts.forEach((text, i) => {
        const right = !['text', 'date'].includes(columns[i].format);
        doc.text(text, x + PADDING, y + PADDING, {
          width: widths[i] - 2 * PADDING,
          align: right ? 'right' : 'left',
        });
        x += widths[i];
      });
      y += height;
      doc
        .moveTo(MARGIN, y)
        .lineTo(MARGIN + width, y)
        .lineWidth(0.4)
        .stroke('#d5e3dc');
    };
    const header = () =>
      draw(
        columns.map((column) => column.header),
        'bold',
        '#e3f3eb',
      );
    const cells = (row: Cell[]) =>
      row.map((cell, i) => pdfCell(cell, columns[i].format));

    y += 14;
    if (y > bottom - 80) newPage();
    paragraph(table.title, 'bold', 12, 2);
    if (table.note) paragraph(table.note, 'regular', 8, 3);
    header();
    if (!table.rows.length) paragraph('No records', 'regular', 8);
    for (const [index, row] of table.rows.entries()) {
      draw(
        cells(row.cells).map((text) => text || EMPTY),
        'regular',
      );
      // Long reports must not hold up other requests
      if (index % 200 === 199) await new Promise(setImmediate);
    }
    if (table.totals && table.rows.length) draw(cells(table.totals), 'bold');
  }
  doc.end();
  await done;
  return Buffer.concat(chunks);
}
