import {
  Controller,
  Get,
  HttpStatus,
  Param,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { CustomHttpException } from 'src/core/exceptions';
import { isAdmin, UserRole } from '../user/enum/user-role.enum';
import { CustomerService } from './customer.service';
import {
  CustomerHistoryQueryDTO,
  CustomerQueryDTO,
} from './dto/customer-query.dto';
import { LogExport } from 'src/modules/export-log/export-log';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Customers')
@Controller('customers')
export class CustomerController {
  constructor(private readonly customerService: CustomerService) {}

  @ApiOperation({
    summary: 'Customers who scanned QR codes, one row per mobile number',
  })
  @Get('')
  async getCustomers(
    @Request() { user }: any,
    @Query() query: CustomerQueryDTO,
  ) {
    return {
      message: 'Customers fetched successfully',
      data: await this.customerService.getCustomers(query, isAdmin(user)),
    };
  }

  @ApiOperation({ summary: 'Every matching customer, for the Excel download' })
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @LogExport('Customers')
  @Get('export')
  async exportCustomers(@Query() query: CustomerQueryDTO) {
    const rows = await this.customerService.exportCustomers(query);
    return {
      message: 'Customers exported successfully',
      data: { total: rows.length, rows },
    };
  }

  @ApiOperation({ summary: 'Lifetime scan history of one customer' })
  @Get(':id/history')
  async getHistory(
    @Request() { user }: any,
    @Param('id') id: string,
    @Query() { campaign }: CustomerHistoryQueryDTO,
  ) {
    const history = await this.customerService.getHistory(
      id,
      isAdmin(user),
      campaign,
    );
    if (!history) {
      throw new CustomHttpException('Customer not found', HttpStatus.NOT_FOUND);
    }
    return { message: 'Customer history fetched successfully', data: history };
  }
}
