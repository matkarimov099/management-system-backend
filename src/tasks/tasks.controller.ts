import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TaskFilterDto } from './dto/task-filter.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @ApiOperation({ summary: 'Create task' })
  create(
    @Body() dto: CreateTaskDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.tasksService.create(dto, userId);
  }

  @Post('search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Search tasks with pagination' })
  findAll(@Body() filter: TaskFilterDto) {
    return this.tasksService.findAll(filter);
  }

  @Get('my-tasks')
  @ApiOperation({ summary: 'Get tasks assigned to current user' })
  findMyTasks(@CurrentUser('userId') userId: string) {
    return this.tasksService.findMyTasks(userId);
  }

  @Get('by-key/:taskKey')
  @ApiOperation({ summary: 'Get task by key (e.g. PRJ-1)' })
  findByKey(@Param('taskKey') taskKey: string) {
    return this.tasksService.findByKey(taskKey);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get task by ID' })
  findById(@Param('id') id: string) {
    return this.tasksService.findById(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update task' })
  update(@Param('id') id: string, @Body() dto: UpdateTaskDto) {
    return this.tasksService.update(id, dto);
  }

  @Post('update-status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update task status' })
  updateStatus(@Body() dto: UpdateTaskStatusDto) {
    return this.tasksService.updateStatus(dto);
  }

  @Delete('assets/:assetId')
  @ApiOperation({ summary: 'Remove asset from task' })
  removeAsset(@Param('assetId') assetId: string) {
    return this.tasksService.removeAsset(assetId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete task' })
  remove(@Param('id') id: string) {
    return this.tasksService.remove(id);
  }
}
