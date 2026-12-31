import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { User } from 'src/modules/user/entitiy/user.entity';
import uuid from 'uuid';
import { PlannedShare, RewardType } from '../reward-plan';

@Schema({ timestamps: true })
export class Order {
  @Prop({ required: true, type: String, default: uuid })
  orderId: string;

  @Prop({ required: true, type: String })
  baseUrl: string;

  @Prop({ required: false, type: String })
  productName: string;

  @Prop({ type: Types.ObjectId, ref: 'Product' })
  product?: Types.ObjectId;

  @Prop({ required: false, type: String })
  outletName: string;

  /** Reward on every QR code. For random campaigns: the most one can pay. */
  @Prop({ required: true, type: Number })
  baseAmount: number;

  /** Campaigns from before random rewards have none and are fixed */
  @Prop({ type: String, enum: RewardType })
  rewardType?: RewardType;

  /** Random campaigns: what was planned. qrAmount is what was handed out. */
  @Prop({ type: Number })
  rewardBudget?: number;

  @Prop({
    type: [{ _id: false, min: Number, max: Number, percentage: Number, quantity: Number }],
    default: undefined,
  })
  rewardShares?: PlannedShare[];

  @Prop({ required: true, type: Number })
  quantity: number;

  @Prop({ type: Number, required: true })
  gstCharges: number;

  @Prop({ type: Number, required: true })
  qrCharge: number;

  @Prop({ type: Number, required: true })
  qrAmount: number;

  @Prop({ type: Number })
  totalCharge: number;

  @Prop({ type: Boolean, default: false })
  processed: boolean;

  @Prop({ type: String })
  logoUrl: string;

  @Prop({ type: String })
  bannerUrl: string;

  @Prop({ type: Boolean, default: true })
  isActive: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  user: Types.ObjectId | User;
}

export type OrderDocument = Order & Document;

export const OrderSchema = SchemaFactory.createForClass(Order);

export const ORDER_MODEL = Order.name;
