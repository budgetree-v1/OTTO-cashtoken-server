import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Outlet {
  @Prop({ required: true, type: String })
  name: string;

  @Prop({ type: String, default: '' })
  location: string;

  @Prop({ required: true, type: Number })
  latitude: number;

  @Prop({ required: true, type: Number })
  longitude: number;
}

export type OutletDocument = Outlet & Document;

export const OutletSchema = SchemaFactory.createForClass(Outlet);

export const OUTLET_MODEL = Outlet.name;
