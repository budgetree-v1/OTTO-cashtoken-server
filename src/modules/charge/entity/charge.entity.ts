import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Charge {
  @Prop({ required: true, type: Number, default: 1, min: 0 })
  qrCharge: number;

  @Prop({ required: true, type: Number, default: 18, min: 0 })
  gst: number;

  @Prop({ required: true, type: Number, default: 2, min: 0 })
  transactionChargeFlatUPI: number;

  @Prop({ required: true, type: Number, default: 5, min: 0 })
  transactionChargeFlatIMPS: number;

  @Prop({ required: true, type: Number, default: 2.5, min: 0 })
  transactionChargePercentageUPI: number;

  @Prop({ default: true }) // status: active or inactive
  status: boolean;
}

export type ChargeDocument = Charge & Document;

export const ChargeSchema = SchemaFactory.createForClass(Charge);

export const CHARGE_MODEL = Charge.name;
