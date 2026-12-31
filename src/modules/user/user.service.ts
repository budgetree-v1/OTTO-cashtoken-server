import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { USER_MODEL, UserDocument } from './entitiy/user.entity';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';
import { WALLET_MODEL, WalletDocument } from '../wallet/entity/wallet.entity';
import { UserQueryDTO } from './dto/user-query.dto';
import { UpdateUserDTO } from './dto/update-user.dto';
import {
  escapeRegex,
  INDIAN_MOBILE_REGEX,
  mobileRegex,
  normalizeEmail,
  normalizeIndianMobile,
} from 'src/core/security/security.utils';

@Injectable()
export class UserService implements OnModuleInit {
  private readonly logger = new Logger(UserService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(USER_MODEL) private userModel: Model<UserDocument>,
    @InjectModel(WALLET_MODEL) private walletModel: Model<WalletDocument>,
  ) {}

  /** The unique indexes can't be built while duplicate accounts exist: say so. */
  onModuleInit() {
    this.userModel.init().catch((error) => {
      this.logger.error(
        `Unique email/mobile indexes are NOT active: ${error?.message}. ` +
          'Run scripts/user-duplicates.mongosh.js to list the duplicate accounts.',
      );
    });
  }

  /** Finds a user by email, ignoring case. */
  async findUser(email: string) {
    try {
      const normalized = normalizeEmail(email);
      if (!normalized) return null;
      // Strength 2 ignores case: older accounts may hold a mixed-case email.
      const matches = await this.userModel
        .find({ email: normalized })
        .collation({ locale: 'en', strength: 2 })
        .sort({ _id: 1 })
        .limit(2);
      return this.oldest(matches, 'email');
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  /** Finds a user by mobile, whether stored as 98..., +91 98..., 091-98... etc. */
  async findUserByPhoneNumber(phoneNumber: string) {
    try {
      const mobile = normalizeIndianMobile(phoneNumber);
      if (!INDIAN_MOBILE_REGEX.test(mobile)) return null;
      const matches = await this.userModel
        .find({ phoneNumber: mobileRegex(mobile) })
        .sort({ _id: 1 })
        .limit(2);
      return this.oldest(matches, 'mobile number');
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }

  /**
   * Duplicates can no longer be created, but old ones may remain until they
   * are cleaned up. Always resolve them to the same account: the oldest.
   */
  private oldest(matches: UserDocument[], field: string) {
    if (matches.length > 1) {
      this.logger.warn(
        `Several accounts share one ${field}; using the oldest (${matches[0]._id}), not ${matches[1]._id}`,
      );
    }
    return matches[0] ?? null;
  }

  /** Throws 409 when another account already uses this email or mobile. */
  private async assertNotRegistered(
    { email, phoneNumber }: { email?: string; phoneNumber?: string },
    exceptId?: Types.ObjectId,
  ) {
    const others = exceptId ? { _id: { $ne: exceptId } } : {};
    if (
      email &&
      (await this.userModel
        .findOne({ ...others, email })
        .collation({ locale: 'en', strength: 2 }))
    ) {
      throw this.alreadyRegistered('email');
    }
    if (
      phoneNumber &&
      (await this.userModel.findOne({
        ...others,
        phoneNumber: mobileRegex(phoneNumber),
      }))
    ) {
      throw this.alreadyRegistered('mobile number');
    }
  }

  private alreadyRegistered(field: string) {
    return new CustomConflictHttpException(
      `Already registered: another account uses this ${field}. To change a role, edit the existing account.`,
      HttpStatus.CONFLICT,
    );
  }

  /** Turns a unique-index violation (two requests at once) into the same 409. */
  private toHttpError(error: any) {
    if (error?.code === 11000) {
      return this.alreadyRegistered(
        error?.keyPattern?.email ? 'email' : 'mobile number',
      );
    }
    return new CustomConflictHttpException(error.message, error.status);
  }

  private validMobile(phoneNumber: string) {
    const mobile = normalizeIndianMobile(phoneNumber);
    if (!INDIAN_MOBILE_REGEX.test(mobile)) {
      throw new CustomConflictHttpException(
        'Please enter a valid 10-digit mobile number',
        HttpStatus.BAD_REQUEST,
      );
    }
    return mobile;
  }

  /** `afterCreate` runs in the same transaction: if it fails, no user is saved. */
  async register(
    input: any,
    afterCreate?: (user: UserDocument, session: ClientSession) => Promise<void>,
  ) {
    const user = {
      ...input,
      email: normalizeEmail(input.email),
      phoneNumber: this.validMobile(input.phoneNumber),
    };
    await this.assertNotRegistered(user);
    const session = await this.connection.startSession();

    try {
      let createdUser;
      await session.withTransaction(async () => {
        // Step 1: Create user with session
        createdUser = await this.userModel.create([user], { session });
        createdUser = createdUser[0]; // create returns an array
        await afterCreate?.(createdUser, session);
      });
      return createdUser;
    } catch (error) {
      throw this.toHttpError(error);
    } finally {
      await session.endSession();
    }
  }

  async getAllUsers(query: UserQueryDTO) {
    try {
      const { limit, page, search, role } = query;
      const aggregatePipeline: any = [
        {
          $match: {
            ...(role ? { role } : {}),
            $or: ['fullName', 'email', 'phoneNumber'].map((field) => ({
              [field]: { $regex: escapeRegex(search), $options: 'i' },
            })),
          },
        },
        { $sort: { createdAt: -1, _id: -1 } },
        {
          $project: {
            _id: 1,
            fullName: 1,
            email: 1,
            phoneNumber: 1,
            role: 1,
            createdAt: 1,
          },
        },
        {
          $facet: {
            metadata: [
              { $count: 'total' },
              {
                $addFields: {
                  page: +page,
                  maxPage: {
                    $ceil: {
                      $divide: ['$total', +limit],
                    },
                  },
                },
              },
            ],
            data: [{ $skip: (+page - 1) * +limit }, { $limit: +limit }],
            // Over every matching user, not only this page
            summary: [{ $group: { _id: '$role', count: { $sum: 1 } } }],
          },
        },
      ];
      return this.userModel.aggregate(aggregatePipeline);
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }
  async findByIdAndDelete(userId: any) {
    try {
      const id = new Types.ObjectId(userId);
      return this.userModel.findByIdAndDelete(id).select('-password');
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }
  async updateUser(userId: string, updateUserDTO: UpdateUserDTO) {
    try {
      const id = new Types.ObjectId(userId);
      const existing = await this.userModel.findById(id);
      if (!existing) {
        throw new CustomConflictHttpException(
          'User not found',
          HttpStatus.NOT_FOUND,
        );
      }

      // Check only what changes, so the role of an account that already has a
      // duplicate (or an old invalid number) can still be corrected.
      const changes: { email?: string; phoneNumber?: string } = {};
      const email = normalizeEmail(updateUserDTO.email);
      if (email !== normalizeEmail(existing.email)) changes.email = email;
      if (
        normalizeIndianMobile(updateUserDTO.phoneNumber) !==
        normalizeIndianMobile(existing.phoneNumber)
      ) {
        changes.phoneNumber = this.validMobile(updateUserDTO.phoneNumber);
      }
      await this.assertNotRegistered(changes, id);

      return await this.userModel
        .findOneAndUpdate(
          { _id: id },
          {
            $set: {
              fullName: updateUserDTO.fullName,
              ...changes,
              ...(updateUserDTO.role ? { role: updateUserDTO.role } : {}),
            },
          },
          { new: true, runValidators: true },
        )
        .select('-password');
    } catch (error) {
      throw this.toHttpError(error);
    }
  }
  async findByIdAndGet(userId: string) {
    try {
      const id = new Types.ObjectId(userId);
      return this.userModel.findById(id).select('-password');
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }
  async getUserCount() {
    try {
      return this.userModel.find().countDocuments();
    } catch (error) {
      throw new CustomConflictHttpException(error.message, error.status);
    }
  }
}
