import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document } from 'mongoose';

@Schema({ timestamps: true })
export class ThreeDQR {
  @Prop({ required: true, type: String, unique: true })
  token: string;

  @Prop({ required: true, type: Number })
  index: number;

  @Prop({ required: true, type: String })
  qrUrl: string;

  @Prop({ required: true, type: String })
  payload: string;

  @Prop({ required: true, type: String })
  batchId: string;

  @Prop({
    required: true,
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
  })
  product: mongoose.Types.ObjectId;

  @Prop({ required: true, type: String })
  productName: string;

  @Prop({ required: true, type: String })
  productSku: string;
}

export type ThreeDQRDocument = ThreeDQR & Document;

export const ThreeDQRSchema = SchemaFactory.createForClass(ThreeDQR);

ThreeDQRSchema.index({ product: 1 });
ThreeDQRSchema.index({ batchId: 1 });
ThreeDQRSchema.index({ productName: 'text', productSku: 'text', token: 'text' });

export const THREE_D_QR_MODEL = ThreeDQR.name;
