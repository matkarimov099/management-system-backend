import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StatisticsService } from './statistics.service';

@ApiTags('Statistics')
@ApiBearerAuth()
@Controller('statistics')
export class StatisticsController {
  constructor(private readonly statisticsService: StatisticsService) {}

  @Get('counts')
  @ApiOperation({ summary: 'Get entity counts (users, teams, projects)' })
  getEntityCounts() {
    return this.statisticsService.getEntityCounts();
  }

  @Get('tasks-count')
  @ApiOperation({ summary: 'Get task statistics' })
  getTaskStatistics() {
    return this.statisticsService.getTaskStatistics();
  }
}
