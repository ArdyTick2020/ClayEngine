import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { AuthGuard } from './auth.guard';

@Global()
@Module({
  providers: [StorageService, AuthGuard],
  exports: [StorageService, AuthGuard],
})
export class CommonModule {}
