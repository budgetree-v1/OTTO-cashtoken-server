import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';
import { generateSignature } from 'src/utils/helper';
import * as crypto from 'crypto';
import { SinglePayoutDTO } from 'src/modules/payout/dto/single-payout.dto';
import { CustomHttpException } from 'src/core/exceptions';
import { InjectModel } from '@nestjs/mongoose';
import {
  TRANSACTION_MODEL,
  TransactionDocument,
} from 'src/modules/transaction/entity/transaction.entity';
import { Model, Types } from 'mongoose';
import { PayoutStatus } from 'src/modules/transaction/enum/transaction.enum';
import { log } from 'console';
import axios from 'axios';

@Injectable()
export class CashfreeService {
  private readonly CLIENT_ID: string;
  private readonly CLIENT_SECRET: string;
  private readonly APP_URL_V1: string;
  private readonly APP_URL_V2: string;
  constructor(
    private readonly httpService: HttpService,
    @InjectModel(TRANSACTION_MODEL)
    private transactionModel: Model<TransactionDocument>,
  ) {
    this.CLIENT_ID = process.env.CLIENT_ID;
    this.CLIENT_SECRET = process.env.CLIENT_SECRET;
    this.APP_URL_V1 = process.env.APP_URL_V1;
    this.APP_URL_V2 = process.env.APP_URL_V2;
  }

  async authorize() {
    try {
      const url = `${this.APP_URL_V1}/payout/v1/authorize`;
      const signature = generateSignature(
        this.CLIENT_ID,
        './keys/cashfree.pem',
      );
      const headers = {
        'Content-Type': 'application/json',
        'X-Client-Id': this.CLIENT_ID,
        'X-Client-Secret': this.CLIENT_SECRET,
        'X-Cf-Signature': signature,
      };

      const response = await firstValueFrom(
        this.httpService.post(url, {}, { headers }),
      );

      return response.data?.data?.token;
    } catch (error) {
      // Log full error for debugging
      console.error('Cashfree auth error:', error?.response?.status, error?.message);

      // Extract meaningful error message
      const message =
        error?.response?.data?.message || error?.message || 'Unknown error';
      const status = error?.response?.status || 500;

      throw new CustomConflictHttpException(message, status);
    }
  }

  //CREATE CASHGRAM LINK
  async createCashgram({
    userID,
    token,
    cashgramId,
    amount,
    name,
    email,
    phone,
    linkExpiry,
    remarks,
    notifyCustomer,
    lattitude,
    longitude,
  }) {
    try {
      const url = `https://payout-api.cashfree.com/payout/v1/createCashgram`;

      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      const payload = {
        cashgramId,
        amount,
        name,
        email,
        phone,
        linkExpiry,
        remarks,
        notifyCustomer,
      };

      const response = await firstValueFrom(
        this.httpService.post(url, payload, { headers }),
      );
      await this.transactionModel.insertOne({
        user: new Types.ObjectId(userID),
        transactionID: cashgramId,
        amount,
        name,
        email,
        phone,
        remarks,
        linkExpiry,
        lattitude,
        longitude,
        payoutStatus: PayoutStatus.PENDING,
      });

      return response.data;
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async getCashgramStatus({
    cashgramId,
    token,
  }: {
    cashgramId: string;
    token: string;
  }) {
    try {
      const url = `https://payout-api.cashfree.com/payout/v1/getCashgramStatus?cashgramId=${cashgramId}`;

      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      const response = await firstValueFrom(
        this.httpService.get(url, { headers }),
      );

      return response.data;
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  async deactivateCashgram({
    cashgramId,
    token,
  }: {
    cashgramId: string;
    token: string;
  }) {
    try {
      const url = `https://payout-api.cashfree.com/payout/v1/deactivateCashgram`;

      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
      const payload = {
        cashgramId,
      };
      const response = await firstValueFrom(
        this.httpService.post(url, payload, { headers }),
      );

      return response.data;
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  generateSignature(): string {
    const data = `${this.CLIENT_ID}${this.CLIENT_SECRET}`; // or as per Cashfree docs
    return crypto
      .createHmac('sha256', this.CLIENT_SECRET)
      .update(data)
      .digest('base64');
  }

  //PAYOUT APIS
  async singlePayout({
    mode = '',
    amount = '',
    txnId = '',
    beneAcc = '',
    beneIfsc = '',
    vpa = '',
    beneName = '',
    fullName = '',
    beneficiary_id = '',
  }) {
    try {
      let instrumentDetails: any = {};

      if (mode === 'upi') {
        instrumentDetails = {
          vpa: vpa,
        };
      } else if (mode === 'imps') {
        instrumentDetails = {
          bank_account_number: beneAcc,
          bank_ifsc: beneIfsc,
        };
      }

      let data = {
        transfer_id: txnId,
        transfer_amount: Number(amount),
        transfer_mode: mode,
        beneficiary_details: {
          beneficiary_name: fullName,
          beneficiary_instrument_details: instrumentDetails,
        },
      };
      const url = `${this.APP_URL_V2}/payout/transfers`;
      const signature = generateSignature(
        this.CLIENT_ID,
        './keys/cashfree.pem',
      );
      const headers = {
        'Content-Type': 'application/json',
        'X-Api-Version': '2024-01-01',
        'X-Client-Id': this.CLIENT_ID,
        'X-Client-Secret': this.CLIENT_SECRET,
        'X-Cf-Signature': signature,
      };

      const response = await firstValueFrom(
        this.httpService.post(url, data, { headers }),
      );

      if (response.data) {
        return { success: true, data: response.data };
      } else {
        return {
          success: false,
          message: response.data.message || 'failed with partner',
          data: response.data,
        };
      }
    } catch (error) {
      // Log status only: the request body holds beneficiary bank details.
      console.error(
        'Cashfree payout error:',
        error?.response?.status,
        error?.response?.data?.message,
      );
      throw new CustomConflictHttpException(
        error?.response?.data?.message || error.message || 'Unknown error',
        error?.response?.status || 500,
      );
    }
  }

  async verifyPayout({ transfer_id = '', cf_transfer_id = '' }) {
    try {
      let data = {
        transfer_id,
        // cf_transfer_id,
      };
      const signature = generateSignature(
        this.CLIENT_ID,
        './keys/cashfree.pem',
      );
      const response = await axios({
        method: 'GET',
        url: `${this.APP_URL_V2}/payout/transfers`,
        headers: {
          'Content-Type': 'application/json',
          'x-api-version': '2024-01-01',
          'x-client-id': this.CLIENT_ID,
          'x-client-secret': this.CLIENT_SECRET,
          'X-Cf-Signature': signature,
        },

        params: data,
      });
      if (response.data) {
        return { success: true, data: response.data };
      } else {
        return {
          success: false,
          message: response.data.message || 'failed with partner',
          data: response.data,
        };
      }
    } catch (error) {
      throw new CustomHttpException(
        error?.response?.data?.message || 'Failed to verify payout',
        error?.response?.status || 500,
      );
    }
  }

  async createBeneficiary({
    beneficiary_name = '',
    bank_account_number = ' ',
    bank_ifsc = '',
    vpa = '',
    beneficiary_email = '',
    beneficiary_phone = '',
    beneficiary_country_code = '',
    beneficiary_address = '',
    beneficiary_city = '',
    beneficiary_state = '',
    beneficiary_postal_code = '',
  }) {
    try {
      const beneficiary_id = `CASH_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      let data = {
        beneficiary_id: beneficiary_id,
        beneficiary_name: beneficiary_name,
        beneficiary_instrument_details: {
          bank_account_number: bank_account_number,
          bank_ifsc: bank_ifsc,
          vpa: vpa,
        },
        beneficiary_contact_details: {
          beneficiary_email: beneficiary_email,
          beneficiary_phone: beneficiary_phone,
          beneficiary_country_code: beneficiary_country_code,
          beneficiary_address: beneficiary_address,
          beneficiary_city: beneficiary_city,
          beneficiary_state: beneficiary_state,
          beneficiary_postal_code: beneficiary_postal_code,
        },
      };
      const signature = generateSignature(
        this.CLIENT_ID,
        './keys/cashfree.pem',
      );
      const response = await axios({
        method: 'post',
        url: `${this.APP_URL_V2}/payout/beneficiary`,
        headers: {
          'Content-Type': 'application/json',
          'x-api-version': '2024-01-01',
          'x-client-id': this.CLIENT_ID,
          'x-client-secret': this.CLIENT_SECRET,
          'X-Cf-Signature': signature,
        },
        data: data,
      });

      if (response.data) {
        return { success: true, data: response.data };
      } else {
        return { success: false, message: response.data };
      }
    } catch (error) {
      return {
        success: false,
        message: error?.response?.data?.message || 'Failed to create beneficiary',
      };
    }
  }
}
