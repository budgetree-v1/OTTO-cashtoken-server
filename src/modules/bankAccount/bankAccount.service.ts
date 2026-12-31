import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { CustomHttpException } from 'src/core/exceptions';
import { ClientSession, Connection, Model, ObjectId, Types } from 'mongoose';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import {
  BANKACCOUNT_MODEL,
  BankAccountDocument,
} from './entity/bankAccount.entity';
import { RECHARGE_MODEL, RechargeDocument } from './entity/recharge.entity';
import { AddAccountDTO } from './dto/account.dto';
import { RechargeDTO } from './dto/recharge.dto';
import { WALLET_MODEL, WalletDocument } from '../wallet/entity/wallet.entity';
import { generateTransactionId } from 'src/utils/helper';
import { escapeRegex, toObjectId } from 'src/core/security/security.utils';

@Injectable()
export class BankAccountService {
  constructor(
    @InjectModel(BANKACCOUNT_MODEL)
    private banAccountModel: Model<BankAccountDocument>,
    @InjectModel(RECHARGE_MODEL)
    private rechargetModel: Model<RechargeDocument>,
    @InjectModel(WALLET_MODEL)
    private walletModel: Model<WalletDocument>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async addAccountDTO(id: string, addAccountDTO: AddAccountDTO) {
    try {
      const { accountHolderName, accountNumber, ifsc, phoneNumber } =
        addAccountDTO;

      return await this.banAccountModel.create({
        accountHolderName,
        accountNumber,
        ifsc,
        phoneNumber,
      });
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async requestrecharge(id: string, rechargeDTO: RechargeDTO) {
    try {
      const { amount, attachment, contactNumber, remarks, bankAccountId } =
        rechargeDTO;
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10_000_000) {
        throw new CustomHttpException('Invalid recharge amount', 400);
      }
      return await this.rechargetModel.create({
        bankAccount: toObjectId(bankAccountId, 'bankAccountId'),
        transactionId: generateTransactionId('TXN', 30),
        amount: Math.round(numericAmount * 100) / 100,
        attachment,
        contactNumber,
        remarks,
        user: new Types.ObjectId(id),
      });
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async getRechargeHistory(paginationDTO: PaginationDTO) {
    try {
      const { limit, page, search } = paginationDTO;
      const aggregatePipeline: any = [
        {
          $match: {
            $and: [
              {
                contactNumber: {
                  $regex: escapeRegex(search),
                  $options: 'i',
                },
              },
            ],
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
      return await this.rechargetModel.aggregate(aggregatePipeline);
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  async bankAccounts(id: string, paginationDTO: PaginationDTO) {
    try {
      const { limit, page, search } = paginationDTO;
      const aggregatePipeline: any = [
        {
          $match: {
            $and: [
              {
                accountNumber: {
                  $regex: escapeRegex(search),
                  $options: 'i',
                },
              },
            ],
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
      return await this.banAccountModel.aggregate(aggregatePipeline);
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  async deleteBankAccount(usrId: string, id: string) {
    try {
      return await this.banAccountModel.findByIdAndDelete(
        new Types.ObjectId(id),
      );
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  async updateBankAccount(
    usrId: string,
    id: string,
    addAccountDTO: AddAccountDTO,
  ) {
    try {
      return await this.banAccountModel.findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        {
          $set: {
            ...addAccountDTO,
          },
        },
        {
          new: true,
        },
      );
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  async getBankAccountBYID(usrId: string, id: string) {
    try {
      return await this.banAccountModel.findById(new Types.ObjectId(id));
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async verifyAccount(accountID: ObjectId) {
    try {
      await this.banAccountModel.findByIdAndUpdate(
        accountID,
        {
          $set: {
            isVerified: true,
          },
        },
        { new: true }, // returns the updated document
      );
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async verifyRechargeRequest(user: any, requestID: string) {
    const session: ClientSession = await this.connection.startSession();
    try {
      session.startTransaction();
      // Only flip an unverified request, so the same request can't credit twice.
      const transaction = await this.rechargetModel.findOneAndUpdate(
        { _id: new Types.ObjectId(requestID), isVerify: false },
        {
          $set: {
            isVerify: true,
          },
        },
        { new: true, session }, // returns the updated document
      );
      if (!transaction) {
        throw new CustomHttpException('Request not found or already accepted');
      }
      const userId: any = transaction?.user;
      let wallet: any = await this.walletModel.findOne().session(session);

      if (!wallet) {
        throw new CustomHttpException('Wallet not found');
      }

      const updatedWallet = await this.walletModel.findByIdAndUpdate(
        { _id: new Types.ObjectId(wallet._id) },
        { $inc: { currentBalance: transaction.amount } },
        { new: true, session },
      );
      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();

      throw new CustomHttpException(error.message, error.status);
    } finally {
      session.endSession();
    }
  }
}
