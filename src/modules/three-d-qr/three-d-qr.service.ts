import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as QRCode from 'qrcode';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { ProductService } from '../product/product.service';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';
import {
  THREE_D_QR_MODEL,
  ThreeDQRDocument,
} from './entity/three-d-qr.entity';
import { GetThreeDQRPaginationDto } from './dto/get-three-d-qr.dto';
import { escapeRegex } from 'src/core/security/security.utils';

export interface GeneratedThreeDQR {
  token: string;
  index: number;
  qrUrl: string;
  payload: string;
}

@Injectable()
export class ThreeDQRService {
  private readonly labelWidth = 280;
  private readonly qrSize = 200;
  private readonly topSectionHeight = 40;
  private readonly bottomSectionHeight = 35;

  constructor(
    @InjectModel(THREE_D_QR_MODEL)
    private readonly threeDQRModel: Model<ThreeDQRDocument>,
    private readonly productService: ProductService,
    private readonly configService: ConfigService,
  ) {}

  async generate(productId: string, quantity: number) {
    const product = await this.productService.findById(productId);

    if (!product.active) {
      throw new CustomConflictHttpException('Product is inactive', 400);
    }

    const batchId = uuidv4();
    const qrs: GeneratedThreeDQR[] = [];
    const documents: Array<{
      token: string;
      index: number;
      qrUrl: string;
      payload: string;
      batchId: string;
      product: Types.ObjectId;
      productName: string;
      productSku: string;
    }> = [];

    for (let index = 1; index <= quantity; index++) {
      const token = uuidv4();
      const payload = this.buildPayload(
        product._id.toString(),
        product.sku,
        token,
        index,
      );
      const qrUrl = await this.generateLabeledQR(payload, product.name);

      qrs.push({
        token,
        index,
        qrUrl,
        payload,
      });

      documents.push({
        token,
        index,
        qrUrl,
        payload,
        batchId,
        product: new Types.ObjectId(product._id.toString()),
        productName: product.name,
        productSku: product.sku,
      });
    }

    await this.threeDQRModel.insertMany(documents);

    return {
      batchId,
      product: {
        id: product._id,
        name: product.name,
        sku: product.sku,
      },
      quantity,
      qrs,
    };
  }

  async findAll(paginationDTO: GetThreeDQRPaginationDto) {
    try {
      const { limit, page, search, product_id } = paginationDTO;
      const match: Record<string, unknown> = {};

      if (product_id) {
        match.product = new Types.ObjectId(product_id);
      }

      if (search) {
        match.$or = [
          { productName: { $regex: escapeRegex(search), $options: 'i' } },
          { productSku: { $regex: escapeRegex(search), $options: 'i' } },
          { token: { $regex: escapeRegex(search), $options: 'i' } },
          { batchId: { $regex: escapeRegex(search), $options: 'i' } },
        ];
      }

      const aggregatePipeline: any = [
        { $match: Object.keys(match).length ? match : {} },
        { $sort: { createdAt: -1 as const } },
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
              {
                $lookup: {
                  from: 'products',
                  localField: 'product',
                  foreignField: '_id',
                  as: 'productDetails',
                },
              },
              {
                $addFields: {
                  productDetails: { $arrayElemAt: ['$productDetails', 0] },
                },
              },
            ],
          },
        },
      ];

      return this.threeDQRModel.aggregate(aggregatePipeline);
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  private buildPayload(
    productId: string,
    sku: string,
    token: string,
    index: number,
  ): string {
    const appUrl = this.configService.get<string>('APP.APP_URL');
    const data = {
      type: '3d-qr',
      productId,
      sku,
      token,
      index,
    };

    if (appUrl) {
      const params = new URLSearchParams({
        type: '3d-qr',
        productId,
        sku,
        token,
        index: String(index),
      });
      return `${appUrl}/three-d-qr/verify?${params.toString()}`;
    }

    return JSON.stringify(data);
  }

  private async generateLabeledQR(
    data: string,
    productName: string,
  ): Promise<string> {
    const qrDataUrl = await QRCode.toDataURL(data, {
      width: this.qrSize,
      margin: 1,
      errorCorrectionLevel: 'M',
    });

    const height =
      this.topSectionHeight + this.qrSize + this.bottomSectionHeight;
    const qrX = (this.labelWidth - this.qrSize) / 2;
    const qrY = this.topSectionHeight;
    const bottomTextY = this.topSectionHeight + this.qrSize + 24;
    const escapedProductName = this.escapeXml(productName);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${this.labelWidth}" height="${height}" viewBox="0 0 ${this.labelWidth} ${height}">
  <rect width="100%" height="100%" fill="#ffffff" stroke="#e5e5e5" stroke-width="1"/>
  <text x="${this.labelWidth / 2}" y="24" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" fill="#111111">${escapedProductName}</text>
  <image x="${qrX}" y="${qrY}" width="${this.qrSize}" height="${this.qrSize}" href="${qrDataUrl}"/>
  <text x="${this.labelWidth / 2}" y="${bottomTextY}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="600" fill="#333333">Verified by 3D Qr</text>
</svg>`;

    const base64 = Buffer.from(svg.trim()).toString('base64');
    return `data:image/svg+xml;base64,${base64}`;
  }

  private escapeXml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
