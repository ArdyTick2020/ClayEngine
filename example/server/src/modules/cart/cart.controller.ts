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
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { AuthGuard } from '../../common/auth.guard';
import type { AuthenticatedRequest } from '../../common/types';
import { CartService } from './cart.service';

class AddCartItemDto {
  @IsString({ message: '缺少商品 ID' })
  productId: string;

  @IsOptional()
  @IsInt({ message: '数量必须为整数' })
  @Min(1, { message: '数量至少为 1' })
  @Max(99, { message: '单次最多加购 99 件' })
  quantity?: number;
}

class UpdateCartItemDto {
  @IsOptional()
  @IsInt({ message: '数量必须为整数' })
  @Min(1, { message: '数量至少为 1' })
  @Max(99, { message: '单品最多购买 99 件' })
  quantity?: number;

  @IsOptional()
  @IsBoolean()
  selected?: boolean;
}

class SelectAllDto {
  @IsBoolean({ message: 'selected 必须为布尔值' })
  selected: boolean;
}

@Controller('cart')
@UseGuards(AuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@Req() req: AuthenticatedRequest) {
    return { success: true, data: this.cartService.getCart(req.user!.id) };
  }

  @Post('items')
  async addItem(@Req() req: AuthenticatedRequest, @Body() dto: AddCartItemDto) {
    const data = await this.cartService.addItem(req.user!.id, dto.productId, dto.quantity ?? 1);
    return { success: true, data };
  }

  @Patch('items/:productId')
  async updateItem(
    @Req() req: AuthenticatedRequest,
    @Param('productId') productId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    const data = await this.cartService.updateItem(req.user!.id, productId, dto);
    return { success: true, data };
  }

  @Post('select-all')
  async selectAll(@Req() req: AuthenticatedRequest, @Body() dto: SelectAllDto) {
    const data = await this.cartService.selectAll(req.user!.id, dto.selected);
    return { success: true, data };
  }

  @Delete('items/:productId')
  async removeItem(@Req() req: AuthenticatedRequest, @Param('productId') productId: string) {
    const data = await this.cartService.removeItem(req.user!.id, productId);
    return { success: true, data };
  }

  @Delete('clear')
  async clearCart(@Req() req: AuthenticatedRequest) {
    const data = await this.cartService.clearCart(req.user!.id);
    return { success: true, data };
  }
}
