import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Module,
  NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { APP_INTERCEPTOR, Reflector } from '@nestjs/core';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import { Model, Schema } from 'mongoose';

const EXPORT_LOG_MODEL = 'export_logs';
const EXPORT_NAME = 'exportName';

/** Who asked for which data, when and with which filters. Never the data itself. */
const ExportLogSchema = new Schema(
  {
    export: { type: String, required: true },
    userId: { type: String, required: true },
    email: { type: String, default: null },
    role: { type: String, required: true },
    params: { type: Object, default: {} },
    filters: { type: Object, default: {} },
    ip: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, minimize: false },
);
ExportLogSchema.index({ createdAt: -1 });

/** Marks a route that hands out data as a file, so that each use is logged. */
export const LogExport = (name: string) => SetMetadata(EXPORT_NAME, name);

export const loggedExportName = (handler: object): string | undefined =>
  Reflect.getMetadata(EXPORT_NAME, handler);

/**
 * Runs after the guards, so only allowed requests are logged. The entry is
 * saved first: when that fails the export fails too, and none goes unrecorded.
 */
@Injectable()
export class ExportLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(EXPORT_LOG_MODEL) private readonly logs: Model<any>,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const name = this.reflector.get<string>(EXPORT_NAME, context.getHandler());
    if (name) {
      const { user, params, query, ip } = context.switchToHttp().getRequest();
      await this.logs.create({
        export: name,
        userId: String(user.id),
        email: user.email,
        role: user.role,
        params: { ...params },
        filters: { ...query },
        ip,
      });
    }
    return next.handle();
  }
}

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: EXPORT_LOG_MODEL, schema: ExportLogSchema },
    ]),
  ],
  providers: [{ provide: APP_INTERCEPTOR, useClass: ExportLogInterceptor }],
})
export class ExportLogModule {}
