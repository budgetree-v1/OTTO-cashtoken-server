import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Model, Types } from 'mongoose';
import { CustomNotFoundException } from 'src/core/exceptions';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';
import { CustomHttpException } from 'src/core/exceptions';
import { ExcelService } from 'src/providers/excel/excel.service';
import { PRODUCT_MODEL, ProductDocument } from './entity/product.entity';
import { BulkProductDto } from './dto/confirm-bulk-product.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductQueryDTO } from './dto/product-query.dto';
import { escapeRegex, toObjectId } from 'src/core/security/security.utils';
import { checkedUrl, downloadImage } from 'src/core/uploads/remote-image';
import {
  IMAGE_RULES,
  isUploadedImage,
  storeImage,
} from 'src/core/uploads/uploaded-files';

export interface BulkRowError {
  row: number;
  reason: string;
  sku?: string;
}

/** A row that can become a product. */
export interface BulkRow {
  row: number;
  data: CreateProductDto;
  /** Image to copy from the web */
  imageLink?: string;
  /** Name of an image file the user has to choose */
  imageFile?: string;
}

export interface BulkReviewResult {
  total: number;
  validCount: number;
  invalidCount: number;
  valid: BulkRow[];
  invalid: BulkRowError[];
}

export interface BulkUploadResult {
  total: number;
  success: number;
  failed: number;
  errors: BulkRowError[];
}

const MAX_ROWS = 500;

/** Column titles, also those of the earlier template. */
const COLUMNS = {
  name: ['productname', 'name'],
  sku: ['skucode', 'sku'],
  description: ['description'],
  link: ['productlink'],
  image: ['productimage'],
  status: ['status', 'active'],
};

/** "Status (Active/Inactive)" and "status" are the same column. */
const columnKey = (title: string) =>
  title
    .replace(/\(.*?\)/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

const ACTIVE = ['active', 'true', 'yes', '1'];
const INACTIVE = ['inactive', 'false', 'no', '0'];

@Injectable()
export class ProductService {
  private readonly templateColumns = [
    { header: 'Product Name', key: 'name', width: 25 },
    { header: 'SKU Code', key: 'sku', width: 20 },
    { header: 'Description', key: 'description', width: 35 },
    { header: 'Product Link', key: 'link', width: 35 },
    { header: 'Product Image', key: 'image', width: 40 },
    { header: 'Status (Active/Inactive)', key: 'status', width: 24 },
  ];

  private readonly sampleRows = [
    {
      name: 'Widget Pro',
      sku: 'WIDGET-001',
      description: 'A great widget',
      link: 'https://example.com/widget-pro',
      image: 'https://example.com/images/widget-pro.jpg',
      status: 'Active',
    },
    {
      name: 'Gadget Lite',
      sku: 'GADGET-002',
      description: 'Lightweight gadget',
      link: '',
      image: 'GADGET-002.png',
      status: 'Inactive',
    },
  ];

  constructor(
    @InjectModel(PRODUCT_MODEL) private productModel: Model<ProductDocument>,
    private readonly excelService: ExcelService,
  ) {}

  async create(createProductDto: CreateProductDto) {
    this.checkImage(createProductDto.imageUrl);
    await this.checkSku(createProductDto.sku);
    try {
      return await this.productModel.create(createProductDto);
    } catch (error) {
      if (error.code === 11000) {
        throw new CustomConflictHttpException('Product with this SKU already exists', 409);
      }
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  /** The unique index tells "abc" and "ABC" apart; people don't. */
  private async checkSku(sku: string, exceptId?: string) {
    const taken = await this.productModel.exists({
      sku: { $regex: `^${escapeRegex(sku)}$`, $options: 'i' },
      ...(exceptId ? { _id: { $ne: new Types.ObjectId(exceptId) } } : {}),
    });
    if (taken) {
      throw new CustomConflictHttpException(
        'Product with this SKU already exists',
        409,
      );
    }
  }

  private checkImage(imageUrl?: string) {
    if (imageUrl && !isUploadedImage('product', imageUrl)) {
      throw new CustomHttpException('Upload the product image again');
    }
  }

  async findAll(query: ProductQueryDTO) {
    try {
      const { limit, page, search, status } = query;
      const match: Record<string, unknown> = {};
      // Products from before the switch existed count as active
      if (status) match.active = status === 'active' ? { $ne: false } : false;
      if (search) {
        match.$or = [
          { name: { $regex: escapeRegex(search), $options: 'i' } },
          { description: { $regex: escapeRegex(search), $options: 'i' } },
          { sku: { $regex: escapeRegex(search), $options: 'i' } },
        ];
      }
      const aggregatePipeline: any = [
        { $match: match },
        { $sort: { createdAt: -1, _id: -1 } },
        {
          $facet: {
            metadata: [
              { $count: 'total' },
              {
                $addFields: {
                  page: +page,
                  maxPage: {
                    $ceil: { $divide: ['$total', +limit] },
                  },
                },
              },
            ],
            data: [
              { $skip: (+page - 1) * +limit },
              { $limit: +limit },
            ],
            // Over every matching product, not only this page
            summary: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  inactive: {
                    $sum: { $cond: [{ $eq: ['$active', false] }, 1, 0] },
                  },
                },
              },
            ],
          },
        },
      ];
      return this.productModel.aggregate(aggregatePipeline);
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async findById(id: string) {
    const _id = toObjectId(id, 'product');
    try {
      const product = await this.productModel.findById(_id);
      if (!product) throw new CustomNotFoundException('Product not found');
      return product;
    } catch (error) {
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async findBySku(sku: string) {
    try {
      const product = await this.productModel.findOne({ sku });
      if (!product) throw new CustomNotFoundException('Product not found');
      return product;
    } catch (error) {
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async update(id: string, updateProductDto: UpdateProductDto) {
    const existing = await this.findById(id);
    // Mongo would store a missing value as null
    const changes: UpdateProductDto = Object.fromEntries(
      Object.entries(updateProductDto).filter(([, value]) => value != null),
    );
    if (changes.imageUrl !== existing.imageUrl) {
      this.checkImage(changes.imageUrl);
    }
    if (changes.sku !== undefined) await this.checkSku(changes.sku, id);
    try {
      const product = await this.productModel.findByIdAndUpdate(
        existing._id,
        { $set: changes },
        { new: true },
      );
      if (!product) throw new CustomNotFoundException('Product not found');
      return product;
    } catch (error) {
      if (error.code === 11000) {
        throw new CustomConflictHttpException('Product with this SKU already exists', 409);
      }
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async remove(id: string) {
    try {
      const result = await this.productModel.findByIdAndDelete(new Types.ObjectId(id));
      if (!result) throw new CustomNotFoundException('Product not found');
      return result;
    } catch (error) {
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async downloadTemplate(): Promise<Buffer> {
    return this.excelService.generateTemplate(
      'Products',
      this.templateColumns,
      this.sampleRows,
    );
  }

  /** Checks every row. Nothing is saved and no image is downloaded yet. */
  async reviewBulkUpload(fileBuffer: Buffer): Promise<BulkReviewResult> {
    const rows = await this.excelService.parseWorkbook(fileBuffer);
    if (!rows.length) {
      throw new CustomHttpException('Excel file has no data rows', 400);
    }
    if (rows.length > MAX_ROWS) {
      throw new CustomHttpException(
        `The file has ${rows.length} products. Upload at most ${MAX_ROWS} at a time`,
        400,
      );
    }
    const titles = Object.keys(rows[0].values).map(columnKey);
    for (const [field, title] of [
      ['name', 'Product Name'],
      ['sku', 'SKU Code'],
    ]) {
      if (!COLUMNS[field].some((key: string) => titles.includes(key))) {
        throw new CustomHttpException(
          `The "${title}" column is missing. Download the template for the right columns`,
          400,
        );
      }
    }

    const parsed: (BulkRow | BulkRowError)[] = await Promise.all(
      rows.map(({ row, values }) => this.parseProductRow(values, row)),
    );
    const invalid = parsed.filter((row): row is BulkRowError => 'reason' in row);
    const checked = parsed.filter((row): row is BulkRow => 'data' in row);

    // Regardless of case, like checkSku()
    const existing = checked.length
      ? await this.productModel
          .find({
            sku: {
              $in: checked.map(
                ({ data }) => new RegExp(`^${escapeRegex(data.sku)}$`, 'i'),
              ),
            },
          })
          .select('sku')
          .lean()
      : [];
    const taken = new Set(existing.map(({ sku }) => sku.toLowerCase()));
    const firstRow = new Map<string, number>();
    const valid = checked.filter(({ row, data }) => {
      const key = data.sku.toLowerCase();
      const reason = taken.has(key)
        ? 'A product with this SKU already exists'
        : firstRow.has(key)
          ? `Row ${firstRow.get(key)} has the same SKU`
          : null;
      if (reason) invalid.push({ row, sku: data.sku, reason });
      else firstRow.set(key, row);
      return !reason;
    });

    return {
      total: rows.length,
      validCount: valid.length,
      invalidCount: invalid.length,
      valid,
      invalid: invalid.sort((a, b) => a.row - b.row),
    };
  }

  /** Creates what it can. Each row that fails is reported with its reason. */
  async confirmBulkUpload(rows: BulkProductDto[]): Promise<BulkUploadResult> {
    if (!rows?.length) {
      throw new CustomHttpException('No products to onboard', 400);
    }
    const errors: BulkRowError[] = [];
    const queue = [...rows];
    const work = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const { row, imageLink, ...product } = next;
        try {
          if (imageLink) {
            // Before the download, so a used SKU leaves no image behind
            await this.checkSku(product.sku);
            product.imageUrl = await storeImage(
              'product',
              await downloadImage(
                imageLink,
                IMAGE_RULES.product.maxMb * 1024 * 1024,
              ),
            );
          }
          await this.create(product);
        } catch (error) {
          errors.push({ row, sku: product.sku, reason: error.message });
        }
      }
    };
    await Promise.all(Array.from({ length: 5 }, work));

    return {
      total: rows.length,
      success: rows.length - errors.length,
      failed: errors.length,
      errors: errors.sort((a, b) => a.row - b.row),
    };
  }

  private async parseProductRow(
    values: Record<string, string>,
    row: number,
  ): Promise<BulkRow | BulkRowError> {
    const byKey = Object.fromEntries(
      Object.entries(values).map(([title, value]) => [columnKey(title), value]),
    );
    const cell = (field: keyof typeof COLUMNS): string =>
      COLUMNS[field].map((key) => byKey[key]).find(Boolean) ?? '';

    const status = cell('status').toLowerCase();
    const image = cell('image');
    const isLink = /^https?:/i.test(image);
    const data = plainToInstance(CreateProductDto, {
      name: cell('name'),
      sku: cell('sku'),
      description: cell('description'),
      ratingUrl: cell('link'),
      active: !INACTIVE.includes(status),
    });
    const wrong = (reason: string) => ({
      row,
      sku: data.sku || undefined,
      reason,
    });

    if (status && ![...ACTIVE, ...INACTIVE].includes(status)) {
      return wrong(`Status must be Active or Inactive, not "${status}"`);
    }
    const [problem] = await validate(data, { stopAtFirstError: true });
    if (problem) {
      return wrong(
        problem.property === 'ratingUrl'
          ? 'Product Link must be a full link, like https://example.com/product'
          : Object.values(problem.constraints)[0],
      );
    }
    if (!image) return { row, data };
    if (isUploadedImage('product', image)) {
      return { row, data: { ...data, imageUrl: image } };
    }
    if (!isLink) return { row, data, imageFile: image };
    try {
      return { row, data, imageLink: checkedUrl(image).href };
    } catch (error) {
      return wrong(error.message);
    }
  }
}
