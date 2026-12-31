import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** When each user last read their notifications. */
@Schema({ timestamps: true })
export class NotificationRead {
  // A string, because superadmins have no user record in this database
  @Prop({ required: true, type: String, unique: true })
  userKey: string;

  @Prop({ required: true, type: Date })
  readAt: Date;
}

export type NotificationReadDocument = NotificationRead & Document;

export const NotificationReadSchema =
  SchemaFactory.createForClass(NotificationRead);

export const NOTIFICATION_READ_MODEL = NotificationRead.name;
