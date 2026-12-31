import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { TransactionService } from './transaction.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { isAdmin, UserRole } from 'src/modules/user/enum/user-role.enum';
import { TransactionQueryDTO } from './dto/transaction-query.dto';
import { GetTransactionsByUserDto } from './dto/get-transactions-by-user.dto';
import { CustomHttpException } from 'src/core/exceptions';
import { LogExport } from 'src/modules/export-log/export-log';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Transactions')
@Controller('transactions')
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  @ApiOperation({
    summary: 'Get Transactions by user name, email, or phone',
    description:
      'Pass at least one of name, email, or phone to fetch all transactions for that payer.',
  })
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  @Get('by-user')
  async getTransactionsByUser(
    @Query() getTransactionsByUserDto: GetTransactionsByUserDto,
  ): Promise<any> {
    try {
      const transactions = await this.transactionService.getTransactionsByUser(
        getTransactionsByUserDto,
      );
      return {
        message: 'Transactions fetched successfully',
        transactions,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  @ApiOperation({
    summary: 'Every transaction matching the filters, for the Excel export',
    description:
      'Admins only. Has full mobile numbers, but no banking details or coordinates.',
  })
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  @LogExport('Transactions')
  @Get('export')
  async exportTransactions(
    @Query() query: TransactionQueryDTO,
  ): Promise<any> {
    const rows = await this.transactionService.exportTransactions(query);
    return {
      message: 'Transactions exported successfully',
      data: { total: rows.length, rows },
    };
  }

  @ApiOperation({
    summary: 'Get Transactions',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('')
  async getQROrders(
    @Request() { user }: any,
    @Query() query: TransactionQueryDTO,
  ): Promise<any> {
    try {
      const transactions = await this.transactionService.getTransactions(
        query,
        isAdmin(user),
      );
      return {
        message: 'Transactions fetched Successfully!',
        transactions,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }
}
