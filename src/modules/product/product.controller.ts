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
import { ProductService } from './product.service';
import { CustomHttpException } from 'src/core/exceptions';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ConfirmBulkProductDto } from './dto/confirm-bulk-product.dto';
import { ProductQueryDTO } from './dto/product-query.dto';

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Product')
@Controller('product')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @ApiOperation({ summary: 'Download Product Onboard Template Excel' })
  @HttpCode(HttpStatus.OK)
  @Header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @Header('Content-Disposition', 'attachment; filename="product-onboard-template.xlsx"')
  @Get('template/download')
  async downloadTemplate(): Promise<StreamableFile> {
    try {
      const buffer = await this.productService.downloadTemplate();
      return new StreamableFile(buffer);
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({
    summary: 'Review Products Excel before onboarding',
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
        // The type depends on the computer. A wrong file fails to open anyway
        if (!/\.xlsx$/i.test(file.originalname)) {
          return cb(
            new CustomHttpException('Only Excel files (.xlsx) are allowed'),
            false,
          );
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
      const data = await this.productService.reviewBulkUpload(file.buffer);
      return {
        message: 'Product Excel reviewed. Confirm to onboard the valid rows.',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({
    summary: 'Confirm bulk onboard Products',
    description:
      'Send the valid rows returned from the review step to create the products. Linked images are copied to this server.',
  })
  @ApiBody({ type: ConfirmBulkProductDto })
  @HttpCode(HttpStatus.CREATED)
  @Post('bulk/confirm')
  async confirmBulkUpload(@Body() confirmBulkProductDto: ConfirmBulkProductDto) {
    try {
      const data = await this.productService.confirmBulkUpload(
        confirmBulkProductDto.products,
      );
      return {
        message: 'Product bulk onboard completed',
        data,
      };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Create Product' })
  @HttpCode(HttpStatus.CREATED)
  @Post()
  async create(@Body() createProductDto: CreateProductDto) {
    try {
      const data = await this.productService.create(createProductDto);
      return { message: 'Product created successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Get All Products' })
  @HttpCode(HttpStatus.OK)
  @Get()
  async findAll(@Query() query: ProductQueryDTO) {
    try {
      const data = await this.productService.findAll(query);
      return { message: 'Products fetched successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Get Product By SKU' })
  @ApiParam({ name: 'sku', type: String, description: 'Product SKU' })
  @HttpCode(HttpStatus.OK)
  @Get('sku/:sku')
  async findBySku(@Param('sku') sku: string) {
    try {
      const data = await this.productService.findBySku(sku);
      return { message: 'Product fetched successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Get Product By ID' })
  @ApiParam({ name: 'id', type: String, description: 'Product ID' })
  @HttpCode(HttpStatus.OK)
  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      const data = await this.productService.findById(id);
      return { message: 'Product fetched successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Update Product' })
  @ApiParam({ name: 'id', type: String, description: 'Product ID' })
  @ApiBody({ type: UpdateProductDto })
  @HttpCode(HttpStatus.OK)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
  ) {
    try {
      const data = await this.productService.update(id, updateProductDto);
      return { message: 'Product updated successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }

  @ApiOperation({ summary: 'Delete Product' })
  @ApiParam({ name: 'id', type: String, description: 'Product ID' })
  @HttpCode(HttpStatus.OK)
  @Delete(':id')
  async remove(@Param('id') id: string) {
    try {
      const data = await this.productService.remove(id);
      return { message: 'Product deleted successfully', data };
    } catch (error) {
      throw new CustomHttpException(error.message, error.statusCode ?? error.status);
    }
  }
}
