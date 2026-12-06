import { Controller, Get, Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { StorageService } from './common/storage.service';
import { AuthModule } from './modules/auth/auth.module';
import { ProductsModule } from './modules/products/products.module';
import { CartModule } from './modules/cart/cart.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { OrdersModule } from './modules/orders/orders.module';

@Controller('health')
class HealthController {
  constructor(private readonly storage: StorageService) {}

  @Get()
  check() {
    return {
      success: true,
      service: 'claymart-server',
      framework: 'NestJS',
      usesClayEngine: false,
      resourceDir: this.storage.getResourceDir(),
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    CommonModule,
    AuthModule,
    ProductsModule,
    CartModule,
    AddressesModule,
    OrdersModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
