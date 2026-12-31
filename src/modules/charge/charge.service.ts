import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  CustomHttpException,
  CustomNotFoundException,
} from 'src/core/exceptions';
import { Charge, CHARGE_MODEL, ChargeDocument } from './entity/charge.entity';
import { Model, Types } from 'mongoose';
import { ChargesDTO } from './dto/charge.dto';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { TransactionService } from '../transaction/transaction.service';

@Injectable()
export class ChargeService {
  constructor(
    @InjectModel(CHARGE_MODEL) private chargeModel: Model<ChargeDocument>,
    private readonly transactionService: TransactionService,
  ) {}

  async setCharges(chargesDTO: ChargesDTO): Promise<Charge> {
    try {
      return await this.chargeModel.create(chargesDTO);
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async getChargeById(id: string): Promise<Charge> {
    const charge = await this.chargeModel.findOne({
      _id: id,
      status: true,
    });
    if (!charge) throw new CustomNotFoundException('Charges not found');
    return charge;
  }

  async getCharges(paginationDTO: PaginationDTO): Promise<Charge[]> {
    try {
      const { limit, page, search } = paginationDTO;
      const aggregatePipeline: any = [
        {
          $match: {
            minAmount: {
              $gte: Number(search) || 0, // use 0 or null fallback based on logic
            },
          },
        },

        {
          $facet: {
            metadata: [
              { $count: 'total' },
              {
                $addFields: {
                  page: +page,
                  maxPage: {
                    $ceil: {
                      $divide: ['$total', +limit],
                    },
                  },
                },
              },
            ],
            data: [{ $skip: (+page - 1) * +limit }, { $limit: +limit }],
          },
        },
      ];
      return await this.chargeModel.find();
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async deleteChargeHard(id: string): Promise<void> {
    const result = await this.chargeModel.deleteOne({
      _id: new Types.ObjectId(id),
    });
    if (result.deletedCount === 0) {
      throw new NotFoundException('User not found');
    }
  }

  async changeStatus(id: string, status: boolean): Promise<any> {
    const user = await this.chargeModel.findByIdAndUpdate(
      id,
      { status: status },
      { new: true },
    );
    if (!user) throw new NotFoundException('Charge not found');
    return user;
  }

  async updateCharges(id: string, chargesDTO: ChargesDTO): Promise<Charge> {
    const user = await this.chargeModel.findByIdAndUpdate(
      id,
      { ...chargesDTO },
      { new: true },
    );
    if (!user) throw new NotFoundException('Charge not found');
    return user;
  }

  async calculateQRCharges(
    quantity: number = 1,
  ): Promise<{ qrCharge: number; gst: number }> {
    const ck: { qrCharge: number; gst: number } =
      await this.chargeModel.findOne({
        status: true,
      });
    let charges: { qrCharge: number; gst: number } = {
      gst: 18,
      qrCharge: 1,
    };
    if (!ck) {
      {
        charges.qrCharge = quantity * 1;
        charges.gst = 18;
      }
    } else {
      charges.qrCharge = quantity * ck?.qrCharge;
      charges.gst = ck?.gst;
    }

    return charges;
  }

  async calculateTransactionCharges(
    amount: number,
    mode: string,
  ): Promise<number> {
    let charge: number = mode == 'bank' ? 5 : 2;

    let ck: {
      transactionChargeFlatUPI: number;
      transactionChargePercentageUPI: number;
      transactionChargeFlatIMPS: number;
    } = await this.chargeModel.findOne({
      status: true,
    });

    if (
      !ck ||
      !ck.transactionChargeFlatUPI ||
      !ck.transactionChargePercentageUPI ||
      !ck.transactionChargeFlatIMPS
    ) {
      ck = {
        transactionChargeFlatUPI: 2,
        transactionChargePercentageUPI: 2.5,
        transactionChargeFlatIMPS: 5,
      };
    }


    let monthlyTransactionAmount =
      await this.transactionService.getMonthlyTransactions();
    console.log(
      'monthlyTransactionAmount.totalAmount',
      monthlyTransactionAmount.totalAmount,
    );

    if (mode !== 'bank') {
      if (!monthlyTransactionAmount || !monthlyTransactionAmount.totalAmount) {
        monthlyTransactionAmount.totalAmount = 0;
      }
      if (monthlyTransactionAmount?.totalAmount >= 250000) {
        const percentage = ck.transactionChargePercentageUPI || 2.5;
        charge = (amount * percentage) / 100;
      } else {
        charge = ck.transactionChargeFlatUPI || 2;
      }
    } else if (mode == 'bank') {
      charge = ck.transactionChargeFlatIMPS || 5;
    }

    return charge;
  }
}
