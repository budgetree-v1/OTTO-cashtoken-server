import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';

const DEFAULT_NOTE = 'Budgetree Cashtoken Program';
const DEFAULT_NARRATION = 'Budgetree Cashtoken Transfer';

@Injectable()
export class BudgetreeService {
  private readonly logger = new Logger(BudgetreeService.name);
  private readonly BASE_URL: string;
  private readonly USERNAME: string;
  private readonly PASSWORD: string;
  private readonly ACCOUNT_NUMBER: string;

  private cachedToken: string | null = null;
  private tokenExpiresAt: number = 0;

  constructor(private readonly httpService: HttpService) {
    // Credentials come from the environment only; no hardcoded fallbacks.
    this.BASE_URL =
      process.env.BUDGETREE_PAYOUT_BASE_URL ||
      'https://budget.bank.siripay.co/api/v1';
    this.USERNAME = process.env.BUDGETREE_PAYOUT_USERNAME;
    this.PASSWORD = process.env.BUDGETREE_PAYOUT_PASSWORD;
    this.ACCOUNT_NUMBER = process.env.BUDGETREE_ACCOUNT_NUMBER;
  }

  /**
   * Retrieves or refreshes JWT access token using Basic Auth.
   * Caches token in memory until expiration (with 30-second buffer).
   */
  async getAccessToken(): Promise<string> {
    if (this.cachedToken && Date.now() < this.tokenExpiresAt - 30000) {
      return this.cachedToken;
    }

    if (!this.USERNAME || !this.PASSWORD) {
      throw new CustomConflictHttpException(
        'Budgetree payout credentials are not configured',
        500,
      );
    }
    try {
      const url = `${this.BASE_URL}/auth/token`;
      const auth = Buffer.from(`${this.USERNAME}:${this.PASSWORD}`).toString(
        'base64',
      );

      const headers = {
        accept: '*/*',
        Authorization: `Basic ${auth}`,
      };

      const response = await firstValueFrom(
        this.httpService.post(url, {}, { headers }),
      );

      const tokenData = response.data?.data;
      if (tokenData?.accessToken) {
        this.cachedToken = tokenData.accessToken;
        const expiresInSec = Number(tokenData.expiresIn) || 300;
        this.tokenExpiresAt = Date.now() + expiresInSec * 1000;
        return this.cachedToken;
      }

      throw new Error(
        `Failed to retrieve access token: ${JSON.stringify(response.data)}`,
      );
    } catch (error) {
      this.cachedToken = null;
      this.tokenExpiresAt = 0;
      this.logger.error(
        'Budgetree auth token error:',
        error?.response?.data || error?.message || error,
      );
      throw new CustomConflictHttpException(
        error?.response?.data?.message ||
          error?.message ||
          'Failed to authenticate with Budgetree',
        error?.response?.status || 500,
      );
    }
  }

  /**
   * Helper to execute HTTP requests with automatic token refresh on 401.
   */
  private async makeAuthenticatedRequest<T>(
    fn: (token: string) => Promise<T>,
  ): Promise<T> {
    let token = await this.getAccessToken();
    try {
      return await fn(token);
    } catch (error) {
      if (error?.response?.status === 401) {
        this.logger.warn(
          'Budgetree token expired or invalid (401). Retrying with fresh token...',
        );
        this.cachedToken = null;
        this.tokenExpiresAt = 0;
        token = await this.getAccessToken();
        return await fn(token);
      }
      throw error;
    }
  }

  /**
   * Initiates a composite payout via the Budgetree payout endpoint.
   */
  async singlePayout({
    amount,
    vpa,
    accountHolderName,
    phone,
    clientReferenceId,
    note = DEFAULT_NOTE,
    beneAcc,
    beneIfsc,
    beneName,
    email,
    mode = 'IMPS',
    purpose = 'refund',
    notes,
    narration,
    inPaise,
    fullName,
    txnId,
  }: {
    amount: number | string;
    vpa?: string;
    accountHolderName?: string;
    fullName?: string;
    phone?: string;
    clientReferenceId?: string;
    txnId?: string;
    note?: string;
    beneAcc?: string;
    beneIfsc?: string;
    beneName?: string;
    email?: string;
    mode?: string;
    purpose?: string;
    notes?: Record<string, any>;
    narration?: string;
    inPaise?: boolean;
    beneficiary_id?: string;
  }) {
    try {
      const refId = clientReferenceId || txnId;
      if (!refId) {
        throw new CustomConflictHttpException(
          'clientReferenceId is required',
          400,
        );
      }

      const contactName =
        accountHolderName || fullName || beneName || 'Budgetree Beneficiary';
      const contactPhone = phone || '9999999999';
      const contactEmail = email || 'support@astral.com';
      const contactNotes = notes || { notes_key_1: note || DEFAULT_NOTE };

      const contact = {
        name: contactName,
        email: contactEmail,
        contact: contactPhone,
        type: 'employee',
        reference_id: refId,
        notes: contactNotes,
      };

      let fund_account: any;
      let payoutMode = (mode || '').toUpperCase();

      if (payoutMode === 'VPA') {
        payoutMode = 'UPI';
      }

      const isUpi = payoutMode === 'UPI' || (!beneAcc && Boolean(vpa));

      if (isUpi && vpa) {
        fund_account = {
          account_type: 'vpa',
          vpa: { address: vpa },
          contact,
        };
        payoutMode = 'UPI';
      } else if (beneAcc && beneIfsc) {
        fund_account = {
          account_type: 'bank_account',
          bank_account: {
            name: beneName || accountHolderName || contactName,
            ifsc: beneIfsc,
            account_number: beneAcc,
          },
          contact,
        };
        if (!payoutMode || payoutMode === 'NEFT' || payoutMode === 'UPI') {
          payoutMode = 'IMPS';
        }
      } else if (vpa) {
        fund_account = {
          account_type: 'vpa',
          vpa: { address: vpa },
          contact,
        };
        payoutMode = 'UPI';
      } else {
        throw new CustomConflictHttpException(
          'Either bank account details (beneAcc, beneIfsc) or UPI VPA is required for payout',
          400,
        );
      }

      // Narration must be at most 30 characters, alphanumeric with spaces
      const rawNarration =
        narration || (note && note !== DEFAULT_NOTE ? note : DEFAULT_NARRATION);
      const formattedNarration =
        String(rawNarration)
          .replace(/[^a-zA-Z0-9 ]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 30) || DEFAULT_NARRATION;

      // Composite payouts require amount in paise (100 paise = ₹1).
      const parsedAmount = Number(amount);
      const amountInPaise = inPaise
        ? Math.round(parsedAmount)
        : Math.round(parsedAmount * 100);

      const payload = {
        account_number: this.ACCOUNT_NUMBER,
        amount: amountInPaise,
        currency: 'INR',
        mode: payoutMode,
        purpose: purpose || 'refund',
        fund_account,
        queue_if_low_balance: true,
        reference_id: refId,
        narration: formattedNarration,
        notes: contactNotes,
      };

      const response = await this.makeAuthenticatedRequest(async (token) => {
        const url = `${this.BASE_URL}/payouts`;
        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };
        return await firstValueFrom(
          this.httpService.post(url, payload, { headers }),
        );
      });

      this.logger.log('Budgetree composite payout response:', response.data);

      const paymentData =
        response.data?.data?.payout || response.data?.data || response.data;

      if (paymentData) {
        const poutId = paymentData.id;
        const utrn = paymentData.utr || paymentData.utrn;
        const status = paymentData.status;

        return {
          success: true,
          message:
            response.data?.message ||
            'Budgetree composite payout created successfully',
          data: {
            id: poutId,
            poutId,
            transfer_id: paymentData.reference_id || refId,
            clientReferenceId: paymentData.reference_id || refId,
            status,
            utrn,
            statusCode: status,
            payMode: paymentData.mode || payoutMode,
            mode: paymentData.mode || payoutMode,
            fees: paymentData.fees,
            tax: paymentData.tax,
            beneficiaryAccountDetails: paymentData.fund_account,
            transactionTerminalAt: paymentData.created_at,
            orderCompletedAt: paymentData.created_at,
            raw: paymentData,
          },
        };
      }

      return {
        success: false,
        message: 'failed with partner',
        data: response.data,
      };
    } catch (error) {
      this.logger.error(
        'Budgetree payout error:',
        error?.response?.data || error?.message || error,
      );
      throw new CustomConflictHttpException(
        error?.response?.data?.message ||
          error?.response?.data?.error?.details ||
          error?.message ||
          'Unknown error during Budgetree payout',
        error?.response?.status || error?.status || 500,
      );
    }
  }

  /**
   * Fetches payout status and normalises it to SUCCESS / FAILED / PENDING.
   * Razorpay-style statuses: queued, pending, processing, processed,
   * reversed, cancelled, rejected, failed.
   */
  async verifyPayout(poutId: string): Promise<{
    status: 'SUCCESS' | 'FAILED' | 'PENDING';
    rawStatus: string;
    utr?: string;
    raw: any;
  }> {
    const res = await this.getPayoutStatus(poutId);
    const payout = res?.data?.payout || res?.data || res;
    const rawStatus = String(payout?.status || '').toLowerCase();

    let status: 'SUCCESS' | 'FAILED' | 'PENDING' = 'PENDING';
    if (rawStatus === 'processed' || rawStatus === 'success') {
      status = 'SUCCESS';
    } else if (
      ['reversed', 'cancelled', 'rejected', 'failed'].includes(rawStatus)
    ) {
      status = 'FAILED';
    }

    return {
      status,
      rawStatus,
      utr: payout?.utr || payout?.utrn,
      raw: res,
    };
  }

  /**
   * Retrieves payout status by payout ID.
   * Route: GET /payouts/{pout_id}/status
   */
  async getPayoutStatus(poutId: string) {
    try {
      const response = await this.makeAuthenticatedRequest(async (token) => {
        const url = `${this.BASE_URL}/payouts/${poutId}/status`;
        const headers = {
          accept: '*/*',
          Authorization: `Bearer ${token}`,
        };
        return await firstValueFrom(this.httpService.get(url, { headers }));
      });

      this.logger.debug(
        `Budgetree payout status for ${poutId}:`,
        response.data,
      );
      return response.data;
    } catch (error) {
      this.logger.error(
        `Budgetree getPayoutStatus error for ${poutId}:`,
        error?.response?.data || error?.message || error,
      );
      throw new CustomConflictHttpException(
        error?.response?.data?.message ||
          error?.message ||
          `Failed to get payout status for ${poutId}`,
        error?.response?.status || 500,
      );
    }
  }
}
