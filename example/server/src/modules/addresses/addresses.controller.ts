import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuthGuard } from '../../common/auth.guard';
import type { AuthenticatedRequest } from '../../common/types';
import { AddressesService } from './addresses.service';

class CreateAddressDto {
  @IsString()
  @MinLength(2, { message: '收件人姓名至少 2 个字符' })
  @MaxLength(30)
  recipient: string;

  @IsString()
  @MinLength(6, { message: '请输入有效的联系电话' })
  @MaxLength(20)
  phone: string;

  @IsString()
  @MinLength(2, { message: '请输入省/直辖市' })
  @MaxLength(30)
  province: string;

  @IsString()
  @MinLength(2, { message: '请输入市/区' })
  @MaxLength(30)
  city: string;

  @IsString()
  @MinLength(4, { message: '请输入详细地址' })
  @MaxLength(160)
  detail: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  tag?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

class UpdateAddressDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(30) recipient?: string;
  @IsOptional() @IsString() @MinLength(6) @MaxLength(20) phone?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(30) province?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(30) city?: string;
  @IsOptional() @IsString() @MinLength(4) @MaxLength(160) detail?: string;
  @IsOptional() @IsString() @MaxLength(12) postalCode?: string;
  @IsOptional() @IsString() @MaxLength(12) tag?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}

@Controller('addresses')
@UseGuards(AuthGuard)
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return { success: true, data: this.addressesService.listByUser(req.user!.id) };
  }

  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateAddressDto) {
    const data = await this.addressesService.create(req.user!.id, dto);
    return { success: true, data };
  }

  @Patch(':id')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    const data = await this.addressesService.update(req.user!.id, id, dto);
    return { success: true, data };
  }

  @Post(':id/default')
  async setDefault(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const data = await this.addressesService.setDefault(req.user!.id, id);
    return { success: true, data };
  }

  @Delete(':id')
  async remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const data = await this.addressesService.remove(req.user!.id, id);
    return { success: true, data };
  }
}
