import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { User } from 'src/modules/user/entitiy/user.entity';
import uuid from 'uuid';
import { PayoutStatus } from '../enum/transaction.enum';

@Schema({ timestamps: true })
export class Transaction {
  @Prop({ required: true, type: String, default: uuid })
  transactionID: string;

  @Prop({ required: true, type: String })
  qrID: string;

  @Prop({ required: true, type: Number })
  amount: number;

  @Prop({ required: true, type: Number })
  transactionCharge: number;

  @Prop({ required: true, type: String })
  name: string;

  @Prop({ type: String })
  email: string;

  @Prop({ type: String })
  phone: string;

  @Prop({ type: String })
  remarks: string;

  @Prop({ required: true, type: String })
  lattitude: string;

  @Prop({ required: false, type: String })
  beneAcc: string;

  @Prop({ required: false, type: String })
  beneIfsc: string;

  @Prop({ required: false, type: String })
  beneName: string;

  @Prop({ required: false, type: String })
  vpa: string;

  @Prop({ required: false, type: String })
  mode: string;

  @Prop({ required: true, type: String })
  longitude: string;

  @Prop({ required: false, type: String })
  userSelfie: string;

  @Prop({ required: true, type: Number })
  beforeWalletBalance: string;
  
  @Prop({ required: true, type: Number })
afterWalletBalance: number;

  // Budgetree payout ID (pout_...) used for status checks
  @Prop({ required: false, type: String })
  payoutId: string;

  // Payout provider: 'budgetree' or 'cashfree' (older transactions have none)
  @Prop({ required: false, type: String })
  provider: string;

  /** What the payout provider said when it failed. Missing on older records. */
  @Prop({ required: false, type: String })
  failureReason?: string;

  @Prop({ required: true, enum: PayoutStatus, type: String })
  payoutStatus: PayoutStatus;
}

export type TransactionDocument = Transaction & Document;

export const TransactionSchema = SchemaFactory.createForClass(Transaction);

TransactionSchema.index({ qrID: 1 });
TransactionSchema.index({ createdAt: -1 });

export const TRANSACTION_MODEL = Transaction.name;
