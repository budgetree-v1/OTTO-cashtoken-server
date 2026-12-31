import { Controller, Get } from '@nestjs/common';
import { VerificationService } from './verification.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Verification Document')
@Controller()
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Get()
  getHello(): string {
    return this.verificationService.getHello();
  }
}
