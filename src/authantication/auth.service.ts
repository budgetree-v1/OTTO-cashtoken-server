//auth.service.ts
import { BadRequestException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RegisterUserDTO } from './dto/user-register.dto';
import { UserService } from 'src/modules/user/user.service';
import * as bcrypt from 'bcrypt';
import { CustomHttpException } from 'src/core/exceptions';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
// import { User } from 'src/users/users.entity';
// import { AccessToken } from './types/AccessToken';
// import { UsersService } from 'src/users/users.service';
// import { RegisterRequestDto } from './dtos/register-request.dto';

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private readonly userService: UserService,
  ) {}

  async validateUser(email: string): Promise<any> {
    const user = await this.userService.findUser(email);
    if (!user) {
      throw new BadRequestException('User not found');
    }

    return user;
  }

  /** The signed-in account. By id: an email could belong to an old duplicate. */
  async validateSession(userId: string): Promise<any> {
    return this.userService.findByIdAndGet(userId);
  }

  async login(user: any): Promise<any> {
    const payload = {
      email: user.email,
      id: user._id,
      role: user.role || UserRole.USER,
    };
    return { access_token: this.jwtService.sign(payload) };
  }

  /** User fields that are safe to return to the browser (never the password hash). */
  toPublicUser(user: any) {
    return {
      _id: user?._id,
      fullName: user?.fullName,
      name: user?.fullName,
      email: user?.email,
      phoneNumber: user?.phoneNumber,
      role: user?.role,
    };
  }

  async compare(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  async registerUser(user: RegisterUserDTO) {
    try {
      const existingUser = await this.userService.findUser(user.email);
      if (existingUser) {
        throw new BadRequestException('Email already exists');
      }

      // Password will be automatically hashed by the pre-save hook in User entity
      await this.userService.register(user);

      return this.login(user);
    } catch (error) {
      throw new CustomHttpException(error.message);
    }
  }
}
