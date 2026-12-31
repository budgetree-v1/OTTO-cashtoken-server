import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { ExcelService } from 'src/providers/excel/excel.service';
import { ConfirmBulkProductDto } from './dto/confirm-bulk-product.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductService } from './product.service';

process.env.STATIC_URL = 'https://api.example.com';
const id = '64b0000000000000000000c1';
const image = `https://api.example.com/uploads/product-1-${'a'.repeat(24)}.png`;

const setup = (taken = false, existing: string[] = []) => {
  const update = jest.fn(async (_id: any, change: any) => change.$set);
  const model = {
    exists: async () => taken,
    create: async (dto: any) => dto,
    findById: async () => ({ _id: id, imageUrl: 'https://old.example/a.png' }),
    findByIdAndUpdate: update,
    find: ({ sku }: any) => ({
      select: () => ({
        lean: async () =>
          existing
            .filter((one) => sku.$in.some((match: RegExp) => match.test(one)))
            .map((one) => ({ sku: one })),
      }),
    }),
  };
  return { service: new ProductService(model as any, new ExcelService()), update };
};

it('requires a name and SKU, and a full rating link', async () => {
  const invalid = async (dto: any) =>
    (await validate(plainToInstance(CreateProductDto, dto))).map((e) => e.property);
  expect(await invalid({ name: ' Tea ', sku: 'T-1' })).toEqual([]);
  expect(await invalid({ name: 'Tea', sku: 'T-1', ratingUrl: '', imageUrl: '' })).toEqual([]);
  expect(await invalid({ name: ' ', sku: '' })).toEqual(['name', 'sku']);
  for (const ratingUrl of ['example.com', 'javascript:alert(1)', 'ftp://example.com/a'])
    expect(await invalid({ name: 'Tea', sku: 'T-1', ratingUrl })).toEqual(['ratingUrl']);
});

it('switching the status changes nothing else', async () => {
  const { service, update } = setup();
  await service.update(id, plainToInstance(UpdateProductDto, { active: false }));
  expect(update.mock.calls[0][1].$set).toEqual({ active: false });
  await service.update(id, plainToInstance(UpdateProductDto, { name: 'Tea', sku: null }));
  expect(update.mock.calls[1][1].$set).toEqual({ name: 'Tea' }); // stays inactive
});

it('refuses a used SKU and images from elsewhere', async () => {
  await expect(setup(true).service.create({ name: 'a', sku: 'b' })).rejects.toThrow('SKU');
  await expect(setup(true).service.update(id, { sku: 'b' })).rejects.toThrow('SKU');
  const { service } = setup();
  await expect(
    service.create({ name: 'a', sku: 'b', imageUrl: 'https://evil.example/x.png' }),
  ).rejects.toThrow('image');
  await service.create({ name: 'a', sku: 'b', imageUrl: image });
  await service.update(id, { imageUrl: 'https://old.example/a.png' }); // unchanged
  await service.update(id, { imageUrl: '' }); // removed
});

describe('bulk upload', () => {
  const HEADERS = ['Product Name', 'SKU Code', 'Description', 'Product Link', 'Product Image', 'Status (Active/Inactive)'];
  const excel = async (rows: any[][], headers = HEADERS) => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Products');
    sheet.addRow(headers);
    rows.forEach((row) => sheet.addRow(row));
    return Buffer.from(await book.xlsx.writeBuffer());
  };

  it('the template has the agreed columns and passes its own review', async () => {
    const { service } = setup();
    const file = await service.downloadTemplate();
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(file as any);
    expect((book.worksheets[0].getRow(1).values as any[]).slice(1)).toEqual(HEADERS);
    const review = await service.reviewBulkUpload(file);
    expect(review.invalid).toEqual([]);
    expect(review.valid).toMatchObject([
      { row: 2, data: { sku: 'WIDGET-001', active: true, ratingUrl: 'https://example.com/widget-pro' }, imageLink: 'https://example.com/images/widget-pro.jpg' },
      { row: 3, data: { sku: 'GADGET-002', active: false }, imageFile: 'GADGET-002.png' },
    ]);
  });

  it('reports each bad row under its Excel row number', async () => {
    const { service } = setup(false, ['Used-1']);
    const review = await service.reviewBulkUpload(
      await excel([
        ['Tea', 'T-1', '', '', '', ''],
        [],
        ['', 'T-2'],
        ['Tea', ''],
        ['Tea', 't-1'],
        ['Tea', 'USED-1'],
        ['Tea', 'T-3', '', 'example', '', ''],
        ['Tea', 'T-4', '', '', 'http://127.0.0.1/a.png', ''],
        ['Tea', 'T-5', '', '', '', 'Maybe'],
        ['Tea', 1234, { richText: [{ text: 'Good ' }, { text: 'tea' }] }, { text: 'https://a.example/x', hyperlink: 'https://a.example/x' }, '', 'INACTIVE'],
      ]),
    );
    expect(review.valid.map(({ row }) => row)).toEqual([2, 11]);
    expect(review.valid[1].data).toMatchObject({ sku: '1234', description: 'Good tea', ratingUrl: 'https://a.example/x', active: false });
    expect(review.invalid.map(({ row, reason }) => `${row}: ${reason}`)).toEqual([
      '4: Enter the product name',
      '5: Enter the SKU / code',
      '6: Row 2 has the same SKU',
      '7: A product with this SKU already exists',
      '8: Product Link must be a full link, like https://example.com/product',
      '9: The image link must be a public http or https address',
      '10: Status must be Active or Inactive, not "maybe"',
    ]);
  });

  it('still takes the earlier template, and names a missing column', async () => {
    const { service } = setup();
    const old = await service.reviewBulkUpload(
      await excel([['Tea', 'Good', 'T-1', 'false']], ['Name', 'Description', 'SKU', 'Active']),
    );
    expect(old.valid[0].data).toMatchObject({ name: 'Tea', sku: 'T-1', active: false });
    await expect(service.reviewBulkUpload(await excel([['Tea']], ['Product Name']))).rejects.toThrow('SKU Code');
    await expect(service.reviewBulkUpload(Buffer.from('no'))).rejects.toThrow('valid .xlsx');
  });

  it('creates the good rows and reports the others', async () => {
    const { service } = setup();
    const products = [
      { row: 2, name: 'Tea', sku: 'T-1', imageUrl: image },
      { row: 3, name: 'Soap', sku: 'S-1', imageLink: 'http://localhost/a.png' },
      { row: 4, name: 'Oil', sku: 'O-1', imageUrl: 'https://evil.example/x.png' },
    ];
    const body = plainToInstance(ConfirmBulkProductDto, { products });
    expect(await validate(body)).toEqual([]);
    const result = await service.confirmBulkUpload(body.products);
    expect(result).toMatchObject({ total: 3, success: 1, failed: 2 });
    expect(result.errors.map(({ row }) => row)).toEqual([3, 4]);
  });
});
