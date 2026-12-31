import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiBody,
  ApiConsumes,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage, Multer } from 'multer';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { UserRole } from 'src/modules/user/enum/user-role.enum';
import { OutletService } from './outlet.service';
import { CustomHttpException } from 'src/core/exceptions';
import { CreateOutletDto } from './dto/create-outlet.dto';
import { UpdateOutletDto } from './dto/update-outlet.dto';
import { ConfirmBulkOutletDto } from './dto/confirm-bulk-outlet.dto';
import { PaginationDTO } from 'src/common/dto/pagination.dto';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Outlet')
@Controller('outlet')
export class OutletController {
  constructor(private readonly outletService: OutletService) {}

  @ApiOperation({ summary: 'Download Outlet Onboard Template Excel' })
  @HttpCode(HttpStatus.OK)
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @Header('Content-Disposition', 'attachment; filename="outlet-onboard-template.xlsx"')
  @Get('template/download')
  async downloadTemplate(): Promise<StreamableFile> {
    try {
      const buffer = await this.outletService.downloadTemplate();
      return new StreamableFile(buffer);
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({
    summary: 'Review Outlets Excel before onboarding',
    description:
      'Upload the filled Excel to validate rows. Returns valid and invalid rows for review. Nothing is saved yet.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @HttpCode(HttpStatus.OK)
  @Post('bulk/review')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowedMimeTypes = [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
        ];
        if (!allowedMimeTypes.includes(file.mimetype)) {
          return cb(new Error('Only Excel files (.xlsx) are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  async reviewBulkUpload(@UploadedFile() file: Multer.File) {
    try {
      if (!file) {
        throw new CustomHttpException('Excel file is required', 400);
      }
      const data = await this.outletService.reviewBulkUpload(file.buffer);
      return {
        message: 'Outlet Excel reviewed. Confirm to onboard the valid rows.',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({
    summary: 'Confirm bulk onboard Outlets',
    description:
      'Send the valid rows returned from the review step to create the outlets.',
  })
  @ApiBody({ type: ConfirmBulkOutletDto })
  @HttpCode(HttpStatus.CREATED)
  @Post('bulk/confirm')
  async confirmBulkUpload(@Body() confirmBulkOutletDto: ConfirmBulkOutletDto) {
    try {
      const data = await this.outletService.confirmBulkUpload(
        confirmBulkOutletDto.outlets,
      );
      return {
        message: 'Outlet bulk onboard completed',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Create Outlet' })
  @HttpCode(HttpStatus.CREATED)
  @Post()
  async create(@Body() createOutletDto: CreateOutletDto) {
    try {
      const data = await this.outletService.create(createOutletDto);
      return { message: 'Outlet created successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Get All Outlets' })
  @HttpCode(HttpStatus.OK)
  @Get()
  async findAll(@Query() paginationDTO: PaginationDTO) {
    try {
      const data = await this.outletService.findAll(paginationDTO);
      return { message: 'Outlets fetched successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Get Outlet By ID' })
  @ApiParam({ name: 'id', type: String, description: 'Outlet ID' })
  @HttpCode(HttpStatus.OK)
  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      const data = await this.outletService.findById(id);
      return { message: 'Outlet fetched successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Update Outlet' })
  @ApiParam({ name: 'id', type: String, description: 'Outlet ID' })
  @ApiBody({ type: UpdateOutletDto })
  @HttpCode(HttpStatus.OK)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateOutletDto: UpdateOutletDto,
  ) {
    try {
      const data = await this.outletService.update(id, updateOutletDto);
      return { message: 'Outlet updated successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Delete Outlet' })
  @ApiParam({ name: 'id', type: String, description: 'Outlet ID' })
  @HttpCode(HttpStatus.OK)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    try {
      const data = await this.outletService.remove(id);
      return { message: 'Outlet deleted successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }
}
