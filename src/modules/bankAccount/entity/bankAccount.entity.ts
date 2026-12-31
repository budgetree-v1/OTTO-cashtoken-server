import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class BankAccount {
  @Prop({ required: true, type: String })
  accountHolderName: string;

  @Prop({ required: true, type: String })
  accountNumber: string;

  @Prop({ required: true, type: String })
  phoneNumber: string;

  @Prop({ required: true, type: String })
  ifsc: string;

  @Prop({ required: true, type: String, default: false })
  isVerified: boolean;
}

export type BankAccountDocument = BankAccount & Document;

export const BankAccountSchema = SchemaFactory.createForClass(BankAccount);

export const BANKACCOUNT_MODEL = BankAccount.name;
