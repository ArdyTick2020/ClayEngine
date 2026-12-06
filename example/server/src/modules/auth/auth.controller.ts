import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthGuard } from '../../common/auth.guard';
import type { AuthenticatedRequest } from '../../common/types';
import { AuthService } from './auth.service';

class LoginDto {
  @IsEmail({}, { message: '请输入有效的邮箱地址' })
  email: string;

  @IsString({ message: '密码不能为空' })
  @MinLength(6, { message: '密码长度至少为 6 位' })
  password: string;
}

class RegisterDto {
  @IsEmail({}, { message: '请输入有效的邮箱地址' })
  email: string;

  @IsString()
  @MinLength(6, { message: '密码长度至少为 6 位' })
  @MaxLength(64)
  password: string;

  @IsString()
  @MinLength(2, { message: '昵称至少 2 个字符' })
  @MaxLength(40)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;
}

class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: '昵称至少 2 个字符' })
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  bio?: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const data = await this.authService.login(dto.email, dto.password);
    return { success: true, data };
  }

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    const data = await this.authService.register(dto);
    return { success: true, data };
  }

  @Post('logout')
  @UseGuards(AuthGuard)
  async logout(@Req() req: AuthenticatedRequest) {
    const data = await this.authService.logout(req.token!);
    return { success: true, data };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() req: AuthenticatedRequest) {
    return { success: true, data: req.user };
  }

  @Patch('me')
  @UseGuards(AuthGuard)
  async updateMe(@Req() req: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    const data = await this.authService.updateProfile(req.user!.id, dto);
    return { success: true, data };
  }
}
