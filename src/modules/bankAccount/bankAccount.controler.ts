import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { BankAccountService } from './bankAccount.service';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { PaginationDTO } from 'src/common/dto/pagination.dto';
import { CustomHttpException } from 'src/core/exceptions';
import { AddAccountDTO } from './dto/account.dto';
import { RechargeDTO } from './dto/recharge.dto';
import { ObjectId } from 'mongoose';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from '../user/enum/user-role.enum';
import { toObjectId } from 'src/core/security/security.utils';

@UseGuards(AuthanticationGuard, RolesGuard)
@ApiTags('Bank Account')
@Controller('bank')
export class BankAccountController {
  constructor(private readonly bankAccountService: BankAccountService) {}

  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Add Bank Account',
    description: '',
  })
  @HttpCode(HttpStatus.CREATED)
  @Post('')
  async addBankAccountDetails(
    @Request() { user }: any,
    @Body() addAccountDTO: AddAccountDTO,
  ): Promise<any> {
    try {
      const response = await this.bankAccountService.addAccountDTO(
        user?.id,
        addAccountDTO,
      );

      return {
        message: 'Account Added Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Get Bank Accounts',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('accounts')
  async getBankAccounts(
    @Request() { user }: any,
    @Query() paginationDTO: PaginationDTO,
  ): Promise<any> {
    try {
      const response = await this.bankAccountService.bankAccounts(
        user?.id,
        paginationDTO,
      );

      return {
        message: 'Accounts Fetch Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Delete Bank Accounts',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Delete('account/:id')
  async deleteBankAccount(
    @Request() { user }: any,
    @Param('id') id: string,
  ): Promise<any> {
    try {
      toObjectId(id, 'id');
      const response = await this.bankAccountService.deleteBankAccount(
        user?.id,
        id,
      );

      return {
        message: 'Accounts Fetch Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Get Bank Account By Id',
    description: '',
  })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'The ID of the Accounts',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('account/:id')
  async getBankAccountById(
    @Request() { user }: any,
    @Param('id') id: string,
  ): Promise<any> {
    try {
      toObjectId(id, 'id');
      const response = await this.bankAccountService.getBankAccountBYID(
        user?.id,
        id,
      );

      return {
        message: 'Account Fetch Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Update Bank Accounts',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('account/:id')
  async updateBankAccount(
    @Request() { user }: any,
    @Param('id') id: string,
    @Body() addAccountDTO: AddAccountDTO,
  ): Promise<any> {
    try {
      toObjectId(id, 'id');
      const response = await this.bankAccountService.updateBankAccount(
        user?.id,
        id,
        addAccountDTO,
      );

      return {
        message: 'Accounts Update Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Get Recharge History',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('')
  async getRechargeHistory(
    @Request() { user }: any,
    @Query() paginationDTO: PaginationDTO,
  ): Promise<any> {
    try {
      const transactions = await this.bankAccountService.getRechargeHistory(
        paginationDTO,
      );

      return {
        message: 'Transactions fetched Successfully!',
        transactions,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Create Recharge Request',
    description: '',
  })
  @HttpCode(HttpStatus.CREATED)
  @Post('recharge-wallet')
  async rechargeRequest(
    @Request() { user }: any,
    @Query() rechargeDTO: RechargeDTO,
  ): Promise<any> {
    try {
      const response = await this.bankAccountService.requestrecharge(
        user?.id,
        rechargeDTO,
      );

      return {
        message: 'Your request is pending!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  // Only the platform super-admin may mark a funding account as verified.
  @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Verify Bank Account',
    description: '',
  })
  @ApiParam({
    name: 'accountID',
    type: String,
    description: 'The ID of the Accounts',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Post('verify-account/:accountID')
  async verifyBankAccount(
    @Request() { user }: any,
    @Param('accountID') accountID: string,
  ): Promise<any> {
    try {
      toObjectId(accountID, 'accountID');
      const response = await this.bankAccountService.verifyAccount(accountID as any);

      return {
        message: 'Bank Account Verify Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }

  // Accepting a recharge credits the wallet: super-admin only, never the requester.
  @Roles(UserRole.SUPERADMIN)
  @ApiOperation({
    summary: 'Accept Recharge Request',
    description: '',
  })
  @ApiParam({
    name: 'requestID',
    type: String,
    description: 'The ID of the Request',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Post('accept-recharge-request/:requestID')
  async acceptRechargeRequest(
    @Request() { user }: any,
    @Param('requestID') requestID: string,
  ): Promise<any> {
    try {
      toObjectId(requestID, 'requestID');
      const response = await this.bankAccountService.verifyRechargeRequest(
        user,
        requestID,
      );

      return {
        message: 'Request Verify Sucessfully!',
        response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode);
    }
  }
}
