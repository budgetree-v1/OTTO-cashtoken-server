import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Types } from 'mongoose';
import { CustomHttpException } from 'src/core/exceptions';
import { isUploadedImage } from 'src/core/uploads/uploaded-files';
import { calculateGST } from 'src/utils/calculation';
import { ChargeService } from '../charge/charge.service';
import { ProductService } from '../product/product.service';
import { WalletService } from '../wallet/wallet.service';
import { CampaignCostDTO, GenerateQRDTO } from './dto/generate-qr.dto';
import { QrsService } from './qrs.service';
import { drawRewards, planRewards, RewardType } from './reward-plan';

const round = (value: number) => Math.round(value * 100) / 100;

/** Prices and creates campaigns. The preview and the real thing share one sum. */
@Injectable()
export class CampaignService {
  private readonly logger = new Logger(CampaignService.name);

  constructor(
    private readonly qrsService: QrsService,
    private readonly walletService: WalletService,
    private readonly chargeService: ChargeService,
    private readonly productService: ProductService,
  ) {}

  /** The reward budget is separate from the platform fee and its GST. */
  async preview(dto: CampaignCostDTO) {
    const { quantity } = dto;
    const { shares, minTotal, maxTotal } = this.planOf(dto);
    // The configured terms: fee for all codes, and the GST rate on it
    const { qrCharge, gst } =
      await this.chargeService.calculateQRCharges(quantity);
    const { gstAmount } = calculateGST(qrCharge, gst);
    const platformFee = round(qrCharge);
    const fees = round(platformFee + gstAmount);
    return {
      quantity,
      shares,
      minRewards: round(minTotal),
      maxRewards: round(maxTotal),
      feePerQr: round(qrCharge / quantity),
      platformFee,
      gstRate: gst,
      gst: gstAmount,
      /** Leaves the wallet when the campaign is created */
      fees,
      /** Fees plus the most the rewards can cost, as they are claimed */
      totalCost: round(fees + maxTotal),
    };
  }

  async create(userId: string, dto: GenerateQRDTO) {
    const cost = await this.preview(dto);
    const random = dto.rewardType === RewardType.RANDOM;
    if (!isUploadedImage('banner', dto.bannerUrl)) {
      throw new CustomHttpException('Upload the banner again');
    }
    if (!isUploadedImage('logo', dto.logoUrl)) {
      throw new CustomHttpException('Upload the logo again');
    }
    const product = await this.productService.findById(dto.productId);
    if (product.active === false) {
      throw new CustomHttpException(
        `${product.name} is inactive. Select another product`,
      );
    }

    const amounts = random ? drawRewards(cost.shares) : null;
    const qrAmount = amounts
      ? amounts.reduce((sum, amount) => sum + amount, 0)
      : cost.maxRewards;

    // Pay first: two requests at once can't both spend the same balance
    if (cost.fees > 0 && !(await this.walletService.tryDebit(cost.fees))) {
      throw new CustomHttpException(
        'You have insufficient balance in your wallet',
        HttpStatus.BAD_REQUEST,
      );
    }

    let order;
    try {
      order = await this.qrsService.createQROrder({
        userId,
        product: new Types.ObjectId(String(product._id)),
        productName: product.name,
        outletName: dto.outletName,
        bannerUrl: dto.bannerUrl,
        logoUrl: dto.logoUrl,
        quantity: dto.quantity,
        baseAmount: random ? dto.maxPerQr : dto.amount,
        qrAmount,
        rewardType: random ? RewardType.RANDOM : RewardType.FIXED,
        ...(random
          ? { rewardBudget: dto.rewardBudget, rewardShares: cost.shares }
          : {}),
        qrCharge: cost.platformFee,
        gstCharges: cost.gst,
        totalCharge: cost.fees,
      });
    } catch (error) {
      this.logger.error(`Campaign not created: ${error?.message}`);
      if (cost.fees > 0) await this.walletService.addAmount(cost.fees);
      throw new CustomHttpException(
        'The campaign could not be created. Nothing was charged',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    await this.qrsService.createFinance({
      orderId: order._id,
      totalQrs: order.quantity,
      totalQrsAmount: order.qrAmount,
      totalTransactionCharges: 0,
      totalScannedQrs: 0,
      totalScannedQrsAmount: 0,
      totalUnScannedQrs: order.quantity,
      baseAmount: order.baseAmount,
      totalUnScannedQrsAmount: order.qrAmount,
    });
    this.qrsService.generateMultipleQR(
      userId,
      amounts ?? order.baseAmount,
      order.quantity,
      order._id,
      order.baseUrl,
    );
    return order;
  }

  private planOf(dto: CampaignCostDTO) {
    if (dto.rewardType === RewardType.RANDOM) {
      return planRewards(
        dto.shares,
        dto.quantity,
        dto.maxPerQr,
        dto.rewardBudget,
      );
    }
    const total = dto.amount * dto.quantity;
    return {
      shares: [
        {
          min: dto.amount,
          max: dto.amount,
          percentage: 100,
          quantity: dto.quantity,
        },
      ],
      minTotal: total,
      maxTotal: total,
    };
  }
}
