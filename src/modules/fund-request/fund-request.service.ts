import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import { Connection, Model } from 'mongoose';
import { join } from 'path';
import * as QRCode from 'qrcode';
import { CustomHttpException } from 'src/core/exceptions';
import { escapeRegex, VPA_REGEX } from 'src/core/security/security.utils';
import { fileType } from 'src/core/uploads/uploaded-files';
import { WALLET_MODEL, WalletDocument } from '../wallet/entity/wallet.entity';
import { CreateFundRequestDTO, FundRequestQueryDTO } from './fund-request.dto';
import {
  FUND_REQUEST_MODEL,
  FundRequestDocument,
  FundRequestStatus,
  PaymentMethod,
} from './fund-request.entity';

/** Not under ./uploads: everything in there is public. */
const RECEIPTS = join(process.cwd(), 'private-uploads', 'receipts');
const IST = 5.5 * 60 * 60 * 1000;

interface SignedIn {
  id: string;
  email?: string;
}

const person = ({ id, email }: SignedIn) => ({ id: String(id), email });

/** Requests to add money to the program wallet, paid by UPI or bank transfer. */
@Injectable()
export class FundRequestService {
  constructor(
    @InjectModel(FUND_REQUEST_MODEL)
    private readonly requestModel: Model<FundRequestDocument>,
    @InjectModel(WALLET_MODEL)
    private readonly walletModel: Model<WalletDocument>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** The account to pay into, or null until all of it is configured. */
  getBankDetails() {
    const details = {
      accountName: process.env.FUNDS_ACCOUNT_NAME?.trim(),
      accountNumber: process.env.FUNDS_ACCOUNT_NUMBER?.trim(),
      ifsc: process.env.FUNDS_IFSC?.trim(),
      bankName: process.env.FUNDS_BANK_NAME?.trim(),
    };
    return Object.values(details).every(Boolean) ? details : null;
  }

  /** The UPI ID to pay to, or null until it is configured. */
  private getUpi() {
    const id = process.env.FUNDS_UPI_ID?.trim();
    if (!id || !VPA_REGEX.test(id)) return null;
    const name =
      process.env.FUNDS_UPI_NAME?.trim() ||
      process.env.FUNDS_ACCOUNT_NAME?.trim() ||
      'Budgetree';
    return { id, name };
  }

  /** Where to pay. Each way is null until it is configured on the server. */
  async getPaymentOptions() {
    const upi = this.getUpi();
    const link =
      upi &&
      `upi://pay?pa=${upi.id}&pn=${encodeURIComponent(upi.name)}&cu=INR`;
    return {
      bank: this.getBankDetails(),
      upi: upi && {
        ...upi,
        qr: await QRCode.toDataURL(link, { width: 480, margin: 2 }),
      },
    };
  }

  async create(user: SignedIn, dto: CreateFundRequestDTO, receipt?: Buffer) {
    const isUpi = dto.method === PaymentMethod.UPI;
    if (!(isUpi ? this.getUpi() : this.getBankDetails())) {
      throw new CustomHttpException(
        `${isUpi ? 'The UPI ID' : 'The bank account'} for payments is not set up yet`,
      );
    }
    const amount = Number(dto.amount);
    if (!(amount > 0 && amount <= 10_000_000)) {
      throw new CustomHttpException(
        'Amount must be between ₹0.01 and ₹1,00,00,000',
      );
    }
    const day = new Date(`${dto.paymentDate}T00:00:00Z`);
    if (
      Number.isNaN(day.getTime()) ||
      day.toISOString().slice(0, 10) !== dto.paymentDate
    ) {
      throw new CustomHttpException('Enter a valid payment date');
    }
    const today = new Date(Date.now() + IST).toISOString().slice(0, 10);
    if (dto.paymentDate > today) {
      throw new CustomHttpException('The payment date is in the future');
    }
    const utr = dto.utr.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^(?=.*\d)[A-Z0-9]{8,30}$/.test(utr)) {
      throw new CustomHttpException('Enter a valid UTR / reference number');
    }
    if (!receipt?.length) {
      throw new CustomHttpException('Upload the payment receipt');
    }
    const type = fileType(receipt);
    if (!type) {
      throw new CustomHttpException(
        'The receipt must be a JPG, PNG or PDF file',
      );
    }
    // The unique index below has the last word; this saves writing the file
    if (await this.requestModel.exists({ activeUtr: utr })) this.duplicateUtr();

    const file = `${crypto.randomBytes(16).toString('hex')}.${type}`;
    await fs.mkdir(RECEIPTS, { recursive: true });
    await fs.writeFile(join(RECEIPTS, file), receipt);
    try {
      const remarks = dto.remarks?.trim() || undefined;
      const by = person(user);
      const created = await this.requestModel.create({
        requestId: `FUND-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
        amount,
        method: dto.method,
        paymentDate: dto.paymentDate,
        utr,
        activeUtr: utr,
        receipt: file,
        status: FundRequestStatus.PENDING,
        requestedBy: by,
        history: [
          { status: FundRequestStatus.PENDING, at: new Date(), by, remarks },
        ],
      });
      return this.toRow(created, user);
    } catch (error) {
      await fs.unlink(join(RECEIPTS, file)).catch(() => undefined);
      if (error?.code === 11000) this.duplicateUtr();
      throw error;
    }
  }

  async list(
    { page, limit, search, status }: FundRequestQueryDTO,
    user: SignedIn,
  ) {
    const filter: any = status ? { status } : {};
    if (search?.trim()) {
      const match = { $regex: escapeRegex(search.trim()), $options: 'i' };
      filter.$or = [
        { requestId: match },
        { utr: match },
        { 'requestedBy.email': match },
      ];
    }
    const [total, rows] = await Promise.all([
      this.requestModel.countDocuments(filter),
      this.requestModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((+page - 1) * +limit)
        .limit(+limit)
        .lean(),
    ]);
    return { total, items: rows.map((row) => this.toRow(row, user)) };
  }

  /**
   * Marks the request approved and credits the wallet, both or neither. Only
   * a pending request matches, so it can't be credited twice.
   */
  async approve(requestId: string, user: SignedIn, remarks?: string) {
    const session = await this.connection.startSession();
    try {
      let approved: FundRequestDocument;
      await session.withTransaction(async () => {
        approved = await this.requestModel.findOneAndUpdate(
          {
            requestId: String(requestId),
            status: FundRequestStatus.PENDING,
            'requestedBy.id': { $ne: String(user.id) },
          },
          this.decision(FundRequestStatus.APPROVED, user, remarks),
          { new: true, session },
        );
        if (!approved) return;
        const wallet = await this.walletModel.findOneAndUpdate(
          {},
          { $inc: { currentBalance: approved.amount } },
          { new: true, session },
        );
        if (!wallet) {
          throw new CustomHttpException(
            'No wallet found',
            HttpStatus.NOT_FOUND,
          );
        }
      });
      if (!approved) await this.explain(requestId, user);
      return this.toRow(approved, user);
    } finally {
      await session.endSession();
    }
  }

  async reject(requestId: string, user: SignedIn, remarks: string) {
    const rejected = await this.requestModel.findOneAndUpdate(
      { requestId: String(requestId), status: FundRequestStatus.PENDING },
      {
        ...this.decision(FundRequestStatus.REJECTED, user, remarks),
        $unset: { activeUtr: 1 },
      },
      { new: true },
    );
    if (!rejected) await this.explain(requestId);
    return this.toRow(rejected, user);
  }

  async getReceipt(requestId: string) {
    const request = await this.requestModel
      .findOne({ requestId: String(requestId) })
      .lean();
    const file =
      request &&
      (await fs.readFile(join(RECEIPTS, request.receipt)).catch(() => null));
    if (!file) {
      throw new CustomHttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }
    const type = {
      jpg: 'image/jpeg',
      png: 'image/png',
      pdf: 'application/pdf',
    }[fileType(file)];
    return { file, type };
  }

  private decision(
    status: FundRequestStatus,
    user: SignedIn,
    remarks?: string,
  ) {
    return {
      $set: { status },
      $push: {
        history: {
          status,
          at: new Date(),
          by: person(user),
          remarks: remarks?.trim() || undefined,
        },
      },
    };
  }

  /** Says why a decision matched no request. */
  private async explain(
    requestId: string,
    approver?: SignedIn,
  ): Promise<never> {
    const request = await this.requestModel
      .findOne({ requestId: String(requestId) })
      .lean();
    if (!request) {
      throw new CustomHttpException('Request not found', HttpStatus.NOT_FOUND);
    }
    throw new CustomHttpException(
      request.status === FundRequestStatus.PENDING && approver
        ? 'Another admin has to approve your own request'
        : `This request is already ${request.status.toLowerCase()}`,
      HttpStatus.CONFLICT,
    );
  }

  private duplicateUtr(): never {
    throw new CustomHttpException(
      'A request with this UTR / reference number already exists',
      HttpStatus.CONFLICT,
    );
  }

  private toRow(request: any, user: SignedIn) {
    return {
      requestId: request.requestId,
      amount: request.amount,
      method: request.method ?? null,
      paymentDate: request.paymentDate,
      utr: request.utr,
      status: request.status,
      requestedBy: request.requestedBy?.email ?? null,
      isOwn: request.requestedBy?.id === String(user.id),
      createdAt: request.createdAt,
      history: request.history.map((event: any) => ({
        status: event.status,
        at: event.at,
        by: event.by?.email ?? null,
        remarks: event.remarks ?? null,
      })),
    };
  }
}
