import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export enum FundRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** How the money was sent */
export enum PaymentMethod {
  UPI = 'UPI',
  NEFT = 'NEFT',
  RTGS = 'RTGS',
  IMPS = 'IMPS',
}

/** Super-admins have no user record here, so people are kept by value. */
@Schema({ _id: false })
export class Person {
  @Prop({ required: true, type: String })
  id: string;

  @Prop({ type: String })
  email?: string;
}

@Schema({ _id: false })
export class FundRequestEvent {
  @Prop({ required: true, enum: FundRequestStatus, type: String })
  status: FundRequestStatus;

  @Prop({ required: true, type: Date })
  at: Date;

  @Prop({ required: true, type: Person })
  by: Person;

  @Prop({ type: String })
  remarks?: string;
}

@Schema({ timestamps: true })
export class FundRequest {
  @Prop({ required: true, type: String, unique: true })
  requestId: string;

  @Prop({ required: true, type: Number, min: 0.01 })
  amount: number;

  /** Missing on requests from before it was asked for: a bank transfer */
  @Prop({ enum: PaymentMethod, type: String })
  method?: PaymentMethod;

  /** YYYY-MM-DD */
  @Prop({ required: true, type: String })
  paymentDate: string;

  /** Upper case, without spaces */
  @Prop({ required: true, type: String })
  utr: string;

  /** Same as utr until the request is rejected, which frees the number again */
  @Prop({ type: String })
  activeUtr?: string;

  /** File name in the private receipts folder */
  @Prop({ required: true, type: String })
  receipt: string;

  @Prop({
    required: true,
    enum: FundRequestStatus,
    type: String,
    default: FundRequestStatus.PENDING,
  })
  status: FundRequestStatus;

  @Prop({ required: true, type: Person })
  requestedBy: Person;

  @Prop({ type: [FundRequestEvent], default: [] })
  history: FundRequestEvent[];
}

export type FundRequestDocument = FundRequest & Document;

export const FundRequestSchema = SchemaFactory.createForClass(FundRequest);

// One payment can only ever be behind one open or approved request
FundRequestSchema.index(
  { activeUtr: 1 },
  {
    unique: true,
    partialFilterExpression: { activeUtr: { $type: 'string' } },
  },
);

export const FUND_REQUEST_MODEL = FundRequest.name;
