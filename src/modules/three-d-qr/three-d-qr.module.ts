import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductModule } from '../product/product.module';
import {
  THREE_D_QR_MODEL,
  ThreeDQRSchema,
} from './entity/three-d-qr.entity';
import { ThreeDQRController } from './three-d-qr.controller';
import { ThreeDQRService } from './three-d-qr.service';

@Module({
  imports: [
    ProductModule,
    MongooseModule.forFeature([
      { name: THREE_D_QR_MODEL, schema: ThreeDQRSchema },
    ]),
  ],
  controllers: [ThreeDQRController],
  providers: [ThreeDQRService],
  exports: [ThreeDQRService, MongooseModule],
})
export class ThreeDQRModule {}
