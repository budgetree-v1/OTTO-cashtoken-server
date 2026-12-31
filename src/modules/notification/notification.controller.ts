import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsISO8601 } from 'class-validator';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
import { NotificationService } from './notification.service';

export class MarkReadDTO {
  @ApiProperty({ description: 'The asOf value returned by GET /notifications' })
  @IsISO8601({ strict: true })
  readAt: string;
}

const userKey = (user: any) => String(user?.id ?? user?._id ?? user?.email);

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Notifications')
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @ApiOperation({ summary: 'Recent notifications and unread count' })
  @Get('')
  async list(@Request() { user }: any) {
    return {
      message: 'Notifications retrieved successfully',
      data: await this.notificationService.list(userKey(user)),
    };
  }

  @ApiOperation({ summary: 'Mark notifications as read up to a point in time' })
  @HttpCode(HttpStatus.OK)
  @Post('read')
  async markRead(@Request() { user }: any, @Body() body: MarkReadDTO) {
    await this.notificationService.markRead(
      userKey(user),
      new Date(body.readAt),
    );
    return { message: 'Notifications marked as read' };
  }
}
