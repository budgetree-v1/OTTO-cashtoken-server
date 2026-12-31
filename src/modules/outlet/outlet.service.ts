import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CustomNotFoundException } from 'src/core/exceptions';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';
import { CustomHttpException } from 'src/core/exceptions';
import { ExcelService } from 'src/providers/excel/excel.service';
import { OUTLET_MODEL, OutletDocument } from './entity/outlet.entity';
import { CreateOutletDto } from './dto/create-outlet.dto';
import { UpdateOutletDto } from './dto/update-outlet.dto';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { escapeRegex } from 'src/core/security/security.utils';

export interface BulkRowError {
  row: number;
  reason: string;
  name?: string;
}

export interface BulkReviewResult {
  total: number;
  validCount: number;
  invalidCount: number;
  valid: { row: number; data: CreateOutletDto }[];
  invalid: BulkRowError[];
}

export interface BulkUploadResult {
  total: number;
  success: number;
  failed: number;
  errors: BulkRowError[];
  created: OutletDocument[];
}

@Injectable()
export class OutletService {
  private readonly templateColumns = [
    { header: 'Name', key: 'name', width: 25 },
    { header: 'Location', key: 'location', width: 35 },
    { header: 'Latitude', key: 'latitude', width: 15 },
    { header: 'Longitude', key: 'longitude', width: 15 },
  ];

  private readonly sampleRows = [
    {
      name: 'Downtown Store',
      location: '123 Main St, City',
      latitude: '28.6139',
      longitude: '77.2090',
    },
    {
      name: 'Mall Outlet',
      location: '456 Mall Road, City',
      latitude: '28.7041',
      longitude: '77.1025',
    },
  ];

  constructor(
    @InjectModel(OUTLET_MODEL) private outletModel: Model<OutletDocument>,
    private readonly excelService: ExcelService,
  ) {}

  async create(createOutletDto: CreateOutletDto) {
    try {
      return await this.outletModel.create(createOutletDto);
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async findAll(paginationDTO: PaginationDTO) {
    try {
      const { limit, page, search } = paginationDTO;
      const match: Record<string, unknown> = {};
      if (search) {
        match.$or = [
          { name: { $regex: escapeRegex(search), $options: 'i' } },
          { location: { $regex: escapeRegex(search), $options: 'i' } },
        ];
      }
      const aggregatePipeline: any = [
        { $match: Object.keys(match).length ? match : {} },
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
          },
        },
      ];
      return this.outletModel.aggregate(aggregatePipeline);
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async findById(id: string) {
    try {
      const outlet = await this.outletModel.findById(new Types.ObjectId(id));
      if (!outlet) throw new CustomNotFoundException('Outlet not found');
      return outlet;
    } catch (error) {
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async update(id: string, updateOutletDto: UpdateOutletDto) {
    try {
      const outlet = await this.outletModel.findByIdAndUpdate(
        new Types.ObjectId(id),
        { $set: updateOutletDto },
        { new: true },
      );
      if (!outlet) throw new CustomNotFoundException('Outlet not found');
      return outlet;
    } catch (error) {
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async remove(id: string) {
    try {
      const result = await this.outletModel.findByIdAndDelete(new Types.ObjectId(id));
      if (!result) throw new CustomNotFoundException('Outlet not found');
      return result;
    } catch (error) {
      if (error instanceof CustomNotFoundException) throw error;
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  async downloadTemplate(): Promise<Buffer> {
    return this.excelService.generateTemplate(
      'Outlets',
      this.templateColumns,
      this.sampleRows,
    );
  }

  async reviewBulkUpload(fileBuffer: Buffer): Promise<BulkReviewResult> {
    const parsedRows = await this.excelService.parseWorkbook(fileBuffer);
    if (!parsedRows.length) {
      throw new CustomHttpException('Excel file has no data rows', 400);
    }

    const valid: { row: number; data: CreateOutletDto }[] = [];
    const invalid: BulkRowError[] = [];

    for (let i = 0; i < parsedRows.length; i++) {
      const { row: rowNumber, values } = parsedRows[i];
      const parsed = this.parseOutletRow(values, rowNumber);

      if ('error' in parsed) {
        invalid.push(parsed.error);
        continue;
      }

      valid.push({ row: rowNumber, data: parsed.dto });
    }

    return {
      total: parsedRows.length,
      validCount: valid.length,
      invalidCount: invalid.length,
      valid,
      invalid,
    };
  }

  async confirmBulkUpload(outlets: CreateOutletDto[]): Promise<BulkUploadResult> {
    if (!outlets?.length) {
      throw new CustomHttpException('No outlets to onboard', 400);
    }

    const result: BulkUploadResult = {
      total: outlets.length,
      success: 0,
      failed: 0,
      errors: [],
      created: [],
    };

    for (let i = 0; i < outlets.length; i++) {
      const rowNumber = i + 1;
      try {
        const created = await this.outletModel.create(outlets[i]);
        result.success += 1;
        result.created.push(created);
      } catch (error) {
        result.failed += 1;
        result.errors.push({
          row: rowNumber,
          name: outlets[i]?.name,
          reason: error.message,
        });
      }
    }

    return result;
  }

  private parseOutletRow(
    row: Record<string, string>,
    rowNumber: number,
  ):
    | { dto: CreateOutletDto }
    | { error: { row: number; reason: string; name?: string } } {
    const name = this.getRowValue(row, ['Name', 'name']);
    const location = this.getRowValue(row, ['Location', 'location']);
    const latitudeRaw = this.getRowValue(row, ['Latitude', 'latitude']);
    const longitudeRaw = this.getRowValue(row, ['Longitude', 'longitude']);

    if (!name) {
      return { error: { row: rowNumber, reason: 'Name is required' } };
    }

    const latitude = Number(latitudeRaw);
    if (latitudeRaw === '' || Number.isNaN(latitude) || latitude < -90 || latitude > 90) {
      return {
        error: {
          row: rowNumber,
          name,
          reason: 'Latitude must be a number between -90 and 90',
        },
      };
    }

    const longitude = Number(longitudeRaw);
    if (longitudeRaw === '' || Number.isNaN(longitude) || longitude < -180 || longitude > 180) {
      return {
        error: {
          row: rowNumber,
          name,
          reason: 'Longitude must be a number between -180 and 180',
        },
      };
    }

    return {
      dto: {
        name,
        location: location || '',
        latitude,
        longitude,
      },
    };
  }

  private getRowValue(row: Record<string, string>, keys: string[]): string {
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== '') return row[key];
    }
    return '';
  }
}
