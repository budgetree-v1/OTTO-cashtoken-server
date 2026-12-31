import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as crypto from 'crypto';
import * as fs from 'fs';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import {
  imageProblem,
  isImageKind,
} from 'src/core/uploads/uploaded-files';
import { UserRole } from 'src/modules/user/enum/user-role.enum';

/** Allowed types. The stored extension comes from here, never from the client filename. */
const ALLOWED: Record<string, { ext: string; magic: number[][] }> = {
  'image/jpeg': { ext: '.jpg', magic: [[0xff, 0xd8, 0xff]] },
  'image/jpg': { ext: '.jpg', magic: [[0xff, 0xd8, 0xff]] },
  'image/png': { ext: '.png', magic: [[0x89, 0x50, 0x4e, 0x47]] },
  'image/gif': { ext: '.gif', magic: [[0x47, 0x49, 0x46, 0x38]] },
  'image/webp': { ext: '.webp', magic: [[0x52, 0x49, 0x46, 0x46]] },
  'application/pdf': { ext: '.pdf', magic: [[0x25, 0x50, 0x44, 0x46]] },
};

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

function hasValidSignature(path: string, mimetype: string): boolean {
  const rule = ALLOWED[mimetype];
  if (!rule) return false;
  const fd = fs.openSync(path, 'r');
  try {
    const header = Buffer.alloc(8);
    fs.readSync(fd, header, 0, 8, 0);
    return rule.magic.some((sig) => sig.every((b, i) => header[i] === b));
  } finally {
    fs.closeSync(fd);
  }
}

@ApiTags('File Upload')
@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@Controller('upload')
export class UploadController {
  // A bulk upload of products sends one request per image
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('file')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Upload a single image or PDF (max 5 MB)',
    description:
      'With kind=banner, logo or product, the type and file size must fit that image. Any dimensions are accepted.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const ext = ALLOWED[file.mimetype]?.ext || '.bin';
          const kind = isImageKind(req.query.kind) ? req.query.kind : 'file';
          cb(null, `${kind}-${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`);
        },
      }),
      limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 5 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED[file.mimetype]) {
          return cb(
            new BadRequestException('Only JPG, PNG, GIF, WEBP and PDF files are allowed'),
            false,
          );
        }
        cb(null, true);
      },
    }),
  )
  async uploadFile(@UploadedFile() file: { path: string; mimetype: string; filename: string; originalname: string }, @Query('kind') kind?: string) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    // The mimetype header is client-controlled: check the real file bytes too.
    if (!hasValidSignature(file.path, file.mimetype)) {
      fs.unlink(file.path, () => undefined);
      throw new BadRequestException('File content does not match its type');
    }
    if (kind !== undefined) {
      const problem = isImageKind(kind)
        ? imageProblem(kind, fs.readFileSync(file.path))
        : 'Unknown image kind';
      if (problem) {
        fs.unlink(file.path, () => undefined);
        throw new BadRequestException(problem);
      }
    }
    return {
      message: 'File uploaded successfully',
      filename: file.filename,
      originalName: file.originalname,
      path: `${process.env.STATIC_URL}/${file.path}`,
    };
  }
}
