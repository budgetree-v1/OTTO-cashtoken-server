import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { User } from 'src/modules/user/entitiy/user.entity';

@Schema({ timestamps: true })
export class Wallet {
  @Prop({ type: Number, default: 0 })
  currentBalance: number;

  @Prop({ required: true, type: Boolean, default: true })
  isActive: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  user: Types.ObjectId | User;
}

export type WalletDocument = Wallet & Document;

export const WalletSchema = SchemaFactory.createForClass(Wallet);

export const WALLET_MODEL = Wallet.name;
