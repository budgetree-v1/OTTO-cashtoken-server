import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { QRSESSION_MODEL, QRSessionDocument } from './entity/qr-session.entity';
import { Model, ObjectId } from 'mongoose';
import { CustomHttpException } from 'src/core/exceptions';
import { InjectModel } from '@nestjs/mongoose';
import { QRDocument } from './entity/qr.entity';
import { generate } from 'rxjs';
import { generateUUID } from 'src/utils/helper';

@Injectable()
export class QrSessionService {
  constructor(
    @InjectModel(QRSESSION_MODEL)
    private qrSessionModel: Model<QRSessionDocument>,
  ) {
    // Initialize any dependencies here if needed
  }

  async createSession(userId: string, qr: QRDocument): Promise<any> {
    try {
      if (qr.inProgress && qr.expiresAt && qr.expiresAt < new Date()) {
        qr.isActive = true;
        qr.heldBy = null;
        qr.expiresAt = null;
        await qr.save();
      }

      if (qr.isUsed) throw new BadRequestException('QR already used');

      if (qr.inProgress && qr.heldBy !== userId) {
        throw new ConflictException('QR is being used by another user');
      }

      // Lock it
      qr.inProgress = true;
      qr.heldBy = userId;
      qr.expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await qr.save();

      let session = await this.qrSessionModel.findOne({ userId: userId });
      if (!session) {
        session = await this.qrSessionModel.create({
          sessionId: generateUUID(),
          userId: userId,
          qrIds: [qr._id],
          totalAmount: qr.amount,
        });
      } else if (!session.qrIds.includes(qr._id)) {
        session.qrIds.push(qr._id);
        session.totalAmount += qr.amount;
        await session.save();
      }

      return {
        totalAmount: session?.totalAmount,
        sessionId: session.sessionId,
        totalQrScanned: session.qrIds.length,
      };
    } catch (error) {
      console.error('Error creating QR session:', error);
      throw new CustomHttpException(
        error.message || 'Failed to create QR session',
        error.status || 500,
      );
    }
  }

  async updateQrSessionStatus(userId: string, sessionId: string): Promise<any> {
    try {
    } catch (error) {
      console.error('Error creating QR session:', error);
      throw new CustomHttpException(
        error.message || 'Failed to create QR session',
        error.status || 500,
      );
    }
  }
}
