import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Finance {
  @Prop({ required: true, type: String })
  financeID: string;

  @Prop({ required: true, type: Number })
  totalQrs: string;

  @Prop({ required: true, type: Number })
  totalQrsAmount: number;

  @Prop({ required: true, type: Number })
  totalTransactionCharges: number;

  @Prop({ required: true, type: Number })
  totalScannedQrs: number;

  @Prop({ required: true, type: Number })
  totalScannedQrsAmount: number;

  @Prop({ required: true, type: Number })
  totalUnScannedQrs: number;

  @Prop({ required: true, type: Number })
  totalUnScannedQrsAmount: number;
  
  @Prop({ required: true, type: Number })
  baseAmount: number;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Order' })
  order: mongoose.Types.ObjectId;
}

export type FinanceDocument = Finance & Document;

export const FinanceSchema = SchemaFactory.createForClass(Finance);

export const FINANCE_MODEL = Finance.name;
