import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { Document, ObjectId, Types } from 'mongoose';
import { Order } from './order.entity';
import { UUID } from 'crypto';

@Schema({ timestamps: true })
export class QRSession {
  @Prop({})
  sessionId: UUID;

  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  totalAmount: number;

  @Prop({ type: [mongoose.Schema.Types.ObjectId], default: [] })
  qrIds: any[];

  @Prop({ default: Date.now, expires: 600 })
  createdAt: Date;
}

export type QRSessionDocument = QRSession & Document;

export const QRSessionSchema = SchemaFactory.createForClass(QRSession);

export const QRSESSION_MODEL = QRSession.name;
