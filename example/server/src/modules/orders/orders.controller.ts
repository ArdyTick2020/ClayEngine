import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { AuthGuard } from '../../common/auth.guard';
import type { AuthenticatedRequest } from '../../common/types';
import { OrdersService } from './orders.service';

class DirectItemDto {
  @IsString()
  productId: string;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;
}

class CreateOrderDto {
  @IsString({ message: '请选择收货地址' })
  addressId: string;

  @IsOptional()
  @IsIn(['SIMULATED_CARD', 'SIMULATED_ALIPAY', 'SIMULATED_WECHAT', 'SIMULATED_WALLET'], {
    message: '不支持的模拟支付方式',
  })
  paymentMethod?: string;

  @IsOptional()
  @IsIn(['STANDARD', 'EXPRESS'], { message: '不支持的配送方式' })
  deliveryMethod?: 'STANDARD' | 'EXPRESS';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  @IsOptional()
  @IsBoolean()
  payNow?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DirectItemDto)
  directItems?: DirectItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(80)
  idempotencyKey?: string;
}

class CancelOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reason?: string;
}

@Controller('orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('analytics/spending')
  getSpending(@Req() req: AuthenticatedRequest) {
    return { success: true, data: this.ordersService.getSpendingAnalytics(req.user!.id) };
  }

  @Get()
  list(@Req() req: AuthenticatedRequest, @Query('status') status?: string) {
    return { success: true, data: this.ordersService.listByUser(req.user!.id, status) };
  }

  @Get(':id')
  detail(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return { success: true, data: this.ordersService.getDetail(req.user!.id, id) };
  }

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateOrderDto,
    @Headers('x-idempotency-key') headerKey?: string,
  ) {
    const result = await this.ordersService.createOrder(req.user!.id, {
      ...dto,
      idempotencyKey: dto.idempotencyKey ?? headerKey,
    });
    return { success: true, data: result.order, duplicate: result.duplicate };
  }

  @Post(':id/pay')
  async pay(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const data = await this.ordersService.payOrder(req.user!.id, id);
    return { success: true, data };
  }

  @Post(':id/ship')
  async ship(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const data = await this.ordersService.shipOrder(req.user!.id, id);
    return { success: true, data };
  }

  @Post(':id/deliver')
  async deliver(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const data = await this.ordersService.deliverOrder(req.user!.id, id);
    return { success: true, data };
  }

  @Post(':id/cancel')
  async cancel(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
  ) {
    const data = await this.ordersService.cancelOrder(req.user!.id, id, dto?.reason);
    return { success: true, data };
  }
}
