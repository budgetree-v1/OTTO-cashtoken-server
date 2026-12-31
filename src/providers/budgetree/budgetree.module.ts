import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { BudgetreeService } from './budgetree.service';

@Module({
  imports: [HttpModule],
  providers: [BudgetreeService],
  exports: [BudgetreeService],
})
export class BudgetreeModule {}
