import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { BankAccount } from './bankAccount.entity';
import { User } from 'src/modules/user/entitiy/user.entity';

@Schema({ timestamps: true })
export class RechargeWallet {
  @Prop({ required: true, type: String })
  transactionId: string;

  @Prop({ required: true, type: Number })
  amount: number;

  @Prop({ required: true, type: String })
  attachment: string;

  @Prop({ required: true, type: String })
  contactNumber: string;

  @Prop({ required: true, type: Boolean, default: false })
  isVerify: boolean;

  @Prop({ required: true, type: String })
  remarks: string;

  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  user: Types.ObjectId | User;

  @Prop({ required: true, type: Types.ObjectId, ref: 'BankAccount' })
  bankAccount: Types.ObjectId | BankAccount;
}

export type RechargeDocument = RechargeWallet & Document;

export const RechargeSchema = SchemaFactory.createForClass(RechargeWallet);

export const RECHARGE_MODEL = RechargeWallet.name;
