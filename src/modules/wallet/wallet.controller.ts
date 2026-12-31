import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import { WalletService } from './wallet.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CustomConflictHttpException } from 'src/core/exceptions/conflicts.exception';
import { CashfreeService } from 'src/providers/cashfree/cashfree.service';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from 'src/modules/user/enum/user-role.enum';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Wallet')
@Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @ApiOperation({
    summary: 'Get Balance',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('available-balance')
  async getBalance(@Req() { user }: any) {
    try {
      console.log('ser hit');
      return this.walletService.getAvailableBalance(user.id);
    } catch (error) {
      throw new CustomConflictHttpException(
        error?.message || 'Failed to get balance',
        error?.status || HttpStatus.CONFLICT,
      );
    }
  }
}
