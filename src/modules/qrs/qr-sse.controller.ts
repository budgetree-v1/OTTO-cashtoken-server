import { Controller, Sse, MessageEvent } from '@nestjs/common';
import { interval, map, Observable } from 'rxjs';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('SSE')
@Controller('sse')
export class SseController {
  @Sse('events')
  @ApiOperation({ summary: 'Subscribe to real-time server events (SSE)' })
  @ApiResponse({
    status: 200,
    description: 'A stream of server-sent events',
    schema: {
      example: {
        data: 'Update #0',
      },
    },
  })
  sendEvents(): Observable<MessageEvent> {
    return interval(3000).pipe(
      map((count) => ({
        data: `Update #${count}`,
      })),
    );
  }
}
