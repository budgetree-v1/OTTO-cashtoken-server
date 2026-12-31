import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class QR {
  @Prop({ required: true, type: String })
  qrID: string;

  @Prop({ required: true, type: String })
  serialID: string;

  @Prop({ required: true, type: String })
  qrUrl: string;

  @Prop({ required: true, type: Number })
  amount: number;

  @Prop({ type: Boolean, default: true })
  isActive: boolean;

  @Prop({ type: Boolean, default: false })
  isUsed: boolean;

  @Prop({ type: Boolean, default: false, required: false })
  inProgress: boolean;

  @Prop()
  heldBy?: string;

  @Prop()
  expiresAt?: Date;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Order' })
  order: mongoose.Types.ObjectId;
}

export type QRDocument = QR & Document;

export const QRSchema = SchemaFactory.createForClass(QR);

QRSchema.index({ qrID: 1 });
QRSchema.index({ order: 1 });

export const QR_MODEL = QR.name;
