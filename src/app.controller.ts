import { Controller, Get } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

@ApiExcludeController()
@Controller()
export class AppController {
  // Health check only. (This route used to trigger a real ₹1 Cashfree payout
  // to a hardcoded account on every unauthenticated request.)
  @Get()
  health() {
    return { message: 'ok' };
  }
}
