import {
  Controller,
  Get,
  Query,
  Request,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthanticationGuard } from 'src/authantication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authantication/guards/roles.guard';
import { Roles } from 'src/core/decorator';
import { isAdmin, UserRole } from '../user/enum/user-role.enum';
import {
  ReportExportDTO,
  ReportFilterDTO,
  ReportRecordsDTO,
} from './dto/report-query.dto';
import { ReportService } from './report.service';
import { LogExport } from 'src/modules/export-log/export-log';

const TYPES = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8',
  pdf: 'application/pdf',
};

@UseGuards(AuthanticationGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.USER, UserRole.SUPERADMIN)
@ApiTags('Reports')
@Controller('reports')
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  @ApiOperation({ summary: 'Every figure and chart on the Reports page' })
  @Get('analytics')
  async getAnalytics(@Query() query: ReportFilterDTO) {
    return {
      message: 'Report fetched successfully',
      data: await this.reportService.getAnalytics(query),
    };
  }

  @ApiOperation({ summary: 'The records behind a figure, page by page' })
  @Get('records')
  async getRecords(@Request() { user }: any, @Query() query: ReportRecordsDTO) {
    return {
      message: 'Records fetched successfully',
      data: await this.reportService.getRecords(query, isAdmin(user)),
    };
  }

  /** Files are for admins only. Everyone else can look, not download. */
  @Roles(UserRole.ADMIN, UserRole.SUPERADMIN)
  @ApiOperation({ summary: 'Every matching record as Excel, CSV or PDF' })
  @LogExport('Reports')
  @Get('export')
  async exportReport(@Query() query: ReportExportDTO) {
    const file = await this.reportService.exportFile(query);
    return new StreamableFile(file, {
      type: TYPES[query.format],
      disposition: `attachment; filename="report.${query.format}"`,
    });
  }
}
