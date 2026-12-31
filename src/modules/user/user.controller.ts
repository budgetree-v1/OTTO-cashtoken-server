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
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiParam,
} from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { CreateUserDto } from './dto/user.dto';
import { UserService } from './user.service';
import { CustomHttpException } from 'src/core/exceptions';
import { UserQueryDTO } from './dto/user-query.dto';
import { UpdateUserDTO } from './dto/update-user.dto';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from './enum/user-role.enum';
import { toObjectId } from 'src/core/security/security.utils';

/** Only a superadmin may grant the superadmin role. */
function assertCanAssignRole(actor: any, role?: UserRole) {
  if (role === UserRole.SUPERADMIN && actor?.role !== UserRole.SUPERADMIN) {
    throw new CustomHttpException('You cannot assign this role', 403);
  }
}

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
@ApiTags('Users')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @ApiOperation({
    summary: 'Create User!',
    description: '',
  })
  @HttpCode(HttpStatus.CREATED)
  @Post('create')
  async createQROrder(
    @Request() { user }: any,
    @Body() createUserDto: CreateUserDto,
  ): Promise<any> {
    try {
      assertCanAssignRole(user, createUserDto.role);
      const created: any = await this.userService.register(createUserDto);
      const { password, ...safe } = created?.toObject ? created.toObject() : created;
      return {
        message: 'User Created Successfully',
        data: safe,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  @ApiOperation({
    summary: 'Get All Users!',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('')
  async getUsers(
    @Request() { user }: any,
    @Query() paginationDTO: UserQueryDTO,
  ): Promise<any> {
    try {
      const response = await this.userService.getAllUsers(paginationDTO);
      return {
        message: 'All Users',
        data: response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  @ApiOperation({
    summary: 'Update User',
    description: '',
  })
  @ApiParam({
    name: 'userId',
    type: String,
    description: 'The ID of the user',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Patch('/:userId')
  async updateUser(
    @Request() { user }: any,
    @Param('userId') userId: string,
    @Body() updateUserDTO: UpdateUserDTO,
  ): Promise<any> {
    try {
      toObjectId(userId, 'userId');
      assertCanAssignRole(user, updateUserDTO.role);
      const response = await this.userService.updateUser(userId, updateUserDTO);
      return {
        message: 'Update User Sucessfully!',
        data: response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }
  @ApiOperation({
    summary: 'Delete User!',
    description: '',
  })
  @ApiParam({
    name: 'userId',
    type: String,
    description: 'The ID of the user',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Delete('/:userId')
  async deleteUser(
    @Request() { user }: any,
    @Param('userId') userId: any,
  ): Promise<any> {
    try {
      toObjectId(userId, 'userId');
      if (String(user?.id) === String(userId)) {
        throw new CustomHttpException('You cannot delete your own account', 400);
      }
      const response = await this.userService.findByIdAndDelete(userId);
      return {
        message: 'User deleted Sucessfully!',
        data: response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  @ApiOperation({
    summary: 'Get User By Id!',
    description: '',
  })
  @ApiParam({
    name: 'userId',
    type: String,
    description: 'The ID of the user',
    example: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('/:userId')
  async getUserByID(
    @Request() { user }: any,
    @Param('userId') userId: any,
  ): Promise<any> {
    try {
      toObjectId(userId, 'userId');
      const response = await this.userService.findByIdAndGet(userId);
      return {
        message: 'User Fetch Sucessfully!',
        data: response,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.status);
    }
  }

  @ApiOperation({
    summary: 'Get User Details!',
    description: '',
  })
  @HttpCode(HttpStatus.OK)
  @Get('user-details')
  async getUserDetails(): Promise<any> {
    try {
      // console.log('===>', user);
      // return {
      //   message: 'User Fetch Sucessfully!',
      //   // data: user,
      // };
    } catch (error) {
      console.log('===>', error);
      throw new CustomHttpException(error.message, error.status);
    }
  }
}
