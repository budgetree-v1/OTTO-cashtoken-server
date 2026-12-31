import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true })
export class Product {
  @Prop({ required: true, type: String })
  name: string;

  @Prop({ type: String, default: '' })
  description: string;

  @Prop({ type: Boolean, default: true })
  active: boolean;

  @Prop({ required: true, type: String, unique: true })
  sku: string;

  /** Rating page of the product */
  @Prop({ type: String, default: '' })
  ratingUrl: string;

  @Prop({ type: String, default: '' })
  imageUrl: string;
}

export type ProductDocument = Product & Document;

export const ProductSchema = SchemaFactory.createForClass(Product);

ProductSchema.index({ sku: 1 }, { unique: true });

export const PRODUCT_MODEL = Product.name;
