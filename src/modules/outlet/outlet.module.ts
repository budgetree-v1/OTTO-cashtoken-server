import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExcelModule } from 'src/providers/excel/excel.module';
import { OUTLET_MODEL, OutletSchema } from './entity/outlet.entity';
import { OutletService } from './outlet.service';
import { OutletController } from './outlet.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: OUTLET_MODEL, schema: OutletSchema }]),
    ExcelModule,
  ],
  controllers: [OutletController],
  providers: [OutletService],
  exports: [OutletService, MongooseModule],
})
export class OutletModule {}
