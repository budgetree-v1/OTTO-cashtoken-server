import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { CustomHttpException } from 'src/core/exceptions';
import { WALLET_MODEL, WalletDocument } from './entity/wallet.entity';
import { Connection, Model, Types } from 'mongoose';
import { types } from 'node:util';

@Injectable()
export class WalletService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(WALLET_MODEL)
    private walletModel: Model<WalletDocument>,
  ) {}
  async getAvailableBalance(
    userId: string,
  ): Promise<{ currentBalance: number }> {
    try {
      const balance = await this.walletModel
        .findOne()
        .select('-_id -user -__v -createdAt -updatedAt');
      return balance;
    } catch (error) {
      throw new CustomHttpException(
        error?.message || 'Failed to get balance',
        error?.status || HttpStatus.CONFLICT,
      );
    }
  }
  async isValidAmount(
    userId: string,
    amount: number,
  ): Promise<{ AvailableBalance: number }> {
    try {
      return this.walletModel.findOne({
        // user: new Types.ObjectId(userId),
        currentBalance: { $gte: amount },
      });
    } catch (error) {
      throw new CustomHttpException(
        error?.message || 'Failed to get balance',
        error?.status || HttpStatus.CONFLICT,
      );
    }
  }

  async deductedAmount(
    userId?: string,
    deductedAmount: number = 0,
  ): Promise<any> {
    const session = await this.connection.startSession();
    try {
      let updatedWallet;
      await session.withTransaction(async () => {
        // Get the first wallet
        const firstWallet = await this.walletModel.findOne({}).session(session);

        if (!firstWallet) {
          throw new CustomHttpException(
            'No wallet found',
            HttpStatus.NOT_FOUND,
          );
        }

        // Check if wallet has sufficient balance
        if (firstWallet.currentBalance < deductedAmount) {
          throw new CustomHttpException(
            'Insufficient balance',
            HttpStatus.BAD_REQUEST,
          );
        }

        // Deduct the amount from the first wallet
        updatedWallet = await this.walletModel.findByIdAndUpdate(
          firstWallet._id,
          {
            $inc: {
              currentBalance: -deductedAmount,
            },
          },
          { session, new: true },
        );
      });

      return updatedWallet;
    } catch (error) {
      throw new CustomHttpException(
        error?.message || 'Failed to update balance',
        error?.status || HttpStatus.CONFLICT,
      );
    }
  }
  /**
   * Atomically debits the program wallet only if it holds enough balance.
   * Returns the updated wallet, or null when the balance is insufficient.
   */
  async tryDebit(amount: number): Promise<{ currentBalance: number } | null> {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new CustomHttpException('Invalid amount', HttpStatus.BAD_REQUEST);
    }
    return this.walletModel.findOneAndUpdate(
      { currentBalance: { $gte: amount } },
      { $inc: { currentBalance: -amount } },
      { new: true },
    );
  }

  async addAmount(deductedAmount: number = 0): Promise<any> {
    if (!Number.isFinite(deductedAmount) || deductedAmount < 0) {
      throw new CustomHttpException('Invalid amount', HttpStatus.BAD_REQUEST);
    }
    const session = await this.connection.startSession();
    try {
      let updatedWallet;
      await session.withTransaction(async () => {
        // Get the first wallet
        const firstWallet = await this.walletModel.findOne({}).session(session);

        if (!firstWallet) {
          throw new CustomHttpException(
            'No wallet found',
            HttpStatus.NOT_FOUND,
          );
        }

        // Deduct the amount from the first wallet
        updatedWallet = await this.walletModel.findByIdAndUpdate(
          firstWallet._id,
          {
            $inc: {
              currentBalance: +deductedAmount,
            },
          },
          { session, new: true },
        );
      });

      return updatedWallet;
    } catch (error) {
      throw new CustomHttpException(
        error?.message || 'Failed to update balance',
        error?.status || HttpStatus.CONFLICT,
      );
    }
  }

  async deductedAmountFromHold(
    userId: string,
    deductedAmount: number = 0,
  ): Promise<any> {
    try {
      await this.walletModel.updateOne(
        // { user: new Types.ObjectId(userId) },
        {
          $inc: {
            currentBalance: -deductedAmount,
            lockedBalance: -deductedAmount,
          },
        },
      );
    } catch (error) {
      throw new CustomHttpException(
        error?.message || 'Failed to update balance',
        error?.status || HttpStatus.CONFLICT,
      );
    }
  }
}
