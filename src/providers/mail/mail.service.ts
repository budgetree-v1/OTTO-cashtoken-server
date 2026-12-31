import { MailerService } from '@nestjs-modules/mailer';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CustomHttpException } from 'src/core/exceptions';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
  ) {}

  /** Sends a login code. Unlike sendMail it waits, and fails when it can't be sent. */
  async sendLoginOtp(to: string, otp: string): Promise<void> {
    const started = Date.now();
    try {
      if (!process.env.MAIL_HOST || !process.env.MAIL_USER) {
        throw new Error('MAIL_* environment variables are not set');
      }
      await this.mailerService.sendMail({
        to,
        from: process.env.MAIL_USER,
        subject: 'Your OttoClick Cash Token login code',
        text: `${otp} is your login code. It works once and expires in 5 minutes. Do not share it with anyone.`,
        html: `<p>Your login code is <strong>${otp}</strong>.</p><p>It works once and expires in 5 minutes. Do not share it with anyone.</p>`,
      });
      // Tells a slow mail server apart from a slow inbox. No address, no code.
      this.logger.log(
        `Login OTP email accepted by the mail server in ${Date.now() - started} ms`,
      );
    } catch (error: any) {
      // Never log the message itself: it contains the OTP
      this.logger.error(
        `Login OTP email not sent: ${error?.code ?? error?.message}`,
      );
      throw new CustomHttpException(
        'Unable to send OTP right now. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  sendMail(
    to: string,
    subject: string,
    html: string,
    buffer?: Buffer,
    attachmentName = 'qr-codes.xlsx',
    attachments?: { filename: string; content: Buffer; contentType?: string }[],
  ): any {
    const finalAttachments =
      attachments && attachments.length
        ? attachments.map((item) => ({
            filename: item.filename,
            content: item.content,
            contentType:
              item.contentType ||
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }))
        : buffer
          ? [
              {
                filename: attachmentName,
                content: buffer,
                contentType:
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              },
            ]
          : undefined;

    this.mailerService
      .sendMail({
        to: `"DigitalCashToken" <${to}>`,
        from: process.env.MAIL_USER,
        subject: subject,
        html: html,
        attachments: finalAttachments,
      })
      .then((success) => {
        console.log(success);
      })
      .catch((err) => {
        console.log(err);
      });
  }
}
