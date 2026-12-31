import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Counter {
  @Prop({ type: String, required: true, unique: true, index: true })
  id: string; // e.g., "qrSerial"

  @Prop({ type: Number, default: 0 })
  seq: number; // atomic sequence number
}

export type CounterDocument = Counter & Document;

export const CounterSchema = SchemaFactory.createForClass(Counter);

// Create index on "id" field (ensures unique counter name)
CounterSchema.index({ id: 1 }, { unique: true });

export const COUNTER_MODEL = Counter.name;
