import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuthGuard } from '../../common/auth.guard';
import type { AuthenticatedRequest } from '../../common/types';
import { ProductsService, type ProductQuery } from './products.service';

class CreateReviewDto {
  @IsInt({ message: '评分必须为整数' })
  @Min(1, { message: '最低 1 星' })
  @Max(5, { message: '最高 5 星' })
  rating: number;

  @IsString()
  @MinLength(2, { message: '评价标题至少 2 个字' })
  @MaxLength(60)
  title: string;

  @IsString()
  @MinLength(5, { message: '评价内容至少 5 个字' })
  @MaxLength(500)
  content: string;
}

@Controller()
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get('categories')
  getCategories() {
    return { success: true, data: this.productsService.getCategories() };
  }

  @Get('products/analytics/overview')
  getAnalytics() {
    return { success: true, data: this.productsService.getAnalyticsOverview() };
  }

  @Get('products')
  listProducts(@Query() query: ProductQuery) {
    return { success: true, data: this.productsService.listProducts(query) };
  }

  @Get('products/:id')
  getProductDetail(@Param('id') id: string) {
    return { success: true, data: this.productsService.getProductDetail(id) };
  }

  @Post('products/:id/reviews')
  @UseGuards(AuthGuard)
  async addReview(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateReviewDto,
  ) {
    const data = await this.productsService.addReview(id, req.user!, dto);
    return { success: true, data };
  }
}
