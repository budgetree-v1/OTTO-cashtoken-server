import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FundRequestController } from './fund-request.controller';
import { FUND_REQUEST_MODEL, FundRequestSchema } from './fund-request.entity';
import { FundRequestService } from './fund-request.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FUND_REQUEST_MODEL, schema: FundRequestSchema },
    ]),
  ],
  controllers: [FundRequestController],
  providers: [FundRequestService],
})
export class FundRequestModule {}
