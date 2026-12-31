import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { UserRole } from '../enum/user-role.enum';
import * as bcrypt from 'bcrypt';
import { normalizeIndianMobile } from 'src/core/security/security.utils';

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, type: String })
  fullName: string;

  @Prop({ required: true, type: String, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, type: String, set: normalizeIndianMobile })
  phoneNumber: string;

  @Prop({ type: String, required: true })
  password: string;

  @Prop({ type: String, enum: UserRole, default: UserRole.USER })
  role: UserRole;
}

export type UserDocument = User & Document & {
  comparePassword(candidatePassword: string): Promise<boolean>;
};


export const UserSchema = SchemaFactory.createForClass(User);

// One account per email and per mobile. Strength 2 ignores case, so it also
// covers accounts saved before emails were lowercased.
UserSchema.index(
  { email: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);
UserSchema.index({ phoneNumber: 1 }, { unique: true });

// Pre-save hook to hash password before saving
UserSchema.pre('save', async function (next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) return next();

  try {
    // Hash the password with a salt round of 10
    const hashedPassword = await bcrypt.hash(this.password, 10);
    this.password = hashedPassword;
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password
UserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export const USER_MODEL = User.name;
