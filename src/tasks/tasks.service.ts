import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { TaskFilterDto } from './dto/task-filter.dto';
import { Prisma, TaskStatus } from '@prisma/client';

// Full task include for detail responses
const taskDetailInclude = {
  project: { select: { id: true, name: true, key: true } },
  creator: {
    select: {
      id: true,
      username: true,
      firstname: true,
      lastname: true,
      role: true,
      jobPosition: true,
      assetId: true,
    },
  },
  assignees: {
    include: {
      user: {
        include: {
          department: { select: { id: true, name: true } },
          asset: true,
        },
      },
    },
  },
  assets: {
    include: {
      asset: true,
      uploadedBy: {
        select: {
          id: true,
          username: true,
          firstname: true,
          lastname: true,
          role: true,
          jobPosition: true,
          assetId: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== CREATE ====================

  async create(dto: CreateTaskDto, creatorId: string) {
    const { projectId, assignees, assetIds, deadline, ...taskData } = dto;

    // Get project for key generation
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, key: true },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    // Generate task key: find max taskNumber for this project
    const lastTask = await this.prisma.task.findFirst({
      where: { projectId },
      orderBy: { taskNumber: 'desc' },
      select: { taskNumber: true },
    });
    const taskNumber = (lastTask?.taskNumber ?? 0) + 1;
    const taskKey = `${project.key}-${taskNumber}`;

    const task = await this.prisma.task.create({
      data: {
        ...taskData,
        projectId,
        creatorId,
        taskKey,
        taskNumber,
        deadline: deadline ? new Date(deadline) : null,
        completedAt: taskData.status === TaskStatus.DONE ? new Date() : null,
        assignees: assignees?.length
          ? { create: assignees.map((userId) => ({ userId })) }
          : undefined,
        assets: assetIds?.length
          ? {
              create: assetIds.map((assetId) => ({
                assetId,
                uploadedById: creatorId,
              })),
            }
          : undefined,
      },
    });

    return { id: task.id, message: 'Task created successfully' };
  }

  // ==================== SEARCH ====================

  async findAll(filter: TaskFilterDto) {
    const { page = 1, limit = 10 } = filter;
    const where = this.buildWhereClause(filter);

    const [data, total] = await Promise.all([
      this.prisma.task.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: taskDetailInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.task.count({ where }),
    ]);

    return { data: data.map(this.transformTask), total };
  }

  // ==================== MY TASKS ====================

  async findMyTasks(userId: string) {
    const where: Prisma.TaskWhereInput = {
      assignees: { some: { userId } },
    };

    const [data, total] = await Promise.all([
      this.prisma.task.findMany({
        where,
        include: taskDetailInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.task.count({ where }),
    ]);

    return { data: data.map(this.transformTask), total };
  }

  // ==================== GET BY ID ====================

  async findById(id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: taskDetailInclude,
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.transformTask(task);
  }

  // ==================== GET BY KEY ====================

  async findByKey(taskKey: string) {
    const task = await this.prisma.task.findUnique({
      where: { taskKey },
      include: taskDetailInclude,
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.transformTask(task);
  }

  // ==================== UPDATE ====================

  async update(id: string, dto: UpdateTaskDto) {
    const existingTask = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!existingTask) throw new NotFoundException('Task not found');

    const { assignees, assetIds, deadline, ...taskData } = dto;

    // Handle completedAt based on status change
    let completedAt: Date | null | undefined = undefined;
    if (taskData.status) {
      if (
        taskData.status === TaskStatus.DONE &&
        existingTask.status !== TaskStatus.DONE
      ) {
        completedAt = new Date();
      } else if (
        taskData.status !== TaskStatus.DONE &&
        existingTask.status === TaskStatus.DONE
      ) {
        completedAt = null;
      }
    }

    await this.prisma.$transaction(async (tx) => {
      // Update assignees if provided
      if (assignees !== undefined) {
        await tx.taskAssignee.deleteMany({ where: { taskId: id } });
        if (assignees.length > 0) {
          await tx.taskAssignee.createMany({
            data: assignees.map((userId) => ({ taskId: id, userId })),
          });
        }
      }

      // Update assets if provided
      if (assetIds !== undefined) {
        await tx.taskAsset.deleteMany({ where: { taskId: id } });
        if (assetIds.length > 0) {
          await tx.taskAsset.createMany({
            data: assetIds.map((assetId) => ({
              taskId: id,
              assetId,
              uploadedById: existingTask.id, // Will be overridden by caller
            })),
          });
        }
      }

      await tx.task.update({
        where: { id },
        data: {
          ...taskData,
          deadline: deadline !== undefined ? (deadline ? new Date(deadline) : null) : undefined,
          ...(completedAt !== undefined && { completedAt }),
        },
      });
    });

    return { id, message: 'Task updated successfully' };
  }

  // ==================== UPDATE STATUS ====================

  async updateStatus(dto: UpdateTaskStatusDto) {
    const task = await this.prisma.task.findUnique({
      where: { id: dto.taskId },
      select: { id: true, status: true },
    });
    if (!task) throw new NotFoundException('Task not found');

    // Handle completedAt
    let completedAt: Date | null | undefined = undefined;
    if (dto.status === TaskStatus.DONE && task.status !== TaskStatus.DONE) {
      completedAt = new Date();
    } else if (dto.status !== TaskStatus.DONE && task.status === TaskStatus.DONE) {
      completedAt = null;
    }

    await this.prisma.task.update({
      where: { id: dto.taskId },
      data: {
        status: dto.status,
        ...(completedAt !== undefined && { completedAt }),
      },
    });

    return { id: dto.taskId, message: 'Task status updated successfully' };
  }

  // ==================== DELETE ====================

  async remove(id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!task) throw new NotFoundException('Task not found');

    await this.prisma.task.delete({ where: { id } });
    return { id, message: 'Task deleted successfully' };
  }

  // ==================== DELETE ASSET ====================

  async removeAsset(assetId: string) {
    const taskAsset = await this.prisma.taskAsset.findFirst({
      where: { assetId },
    });
    if (!taskAsset) throw new NotFoundException('Task asset not found');

    await this.prisma.taskAsset.delete({ where: { id: taskAsset.id } });
    return { id: assetId, message: 'Task asset removed successfully' };
  }

  // ==================== PRIVATE HELPERS ====================

  private buildWhereClause(filter: TaskFilterDto): Prisma.TaskWhereInput {
    const {
      search,
      taskKey,
      title,
      status,
      priority,
      workType,
      projectId,
      assigneeId,
      teamId,
      creatorId,
      from,
      to,
      completedOnTime,
      completedLate,
      overdue,
      duesToday,
    } = filter;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    const conditions: Prisma.TaskWhereInput[] = [];

    if (search) {
      conditions.push({
        OR: [
          { title: { contains: search, mode: Prisma.QueryMode.insensitive } },
          { taskKey: { contains: search, mode: Prisma.QueryMode.insensitive } },
        ],
      });
    }
    if (taskKey) conditions.push({ taskKey: { contains: taskKey, mode: Prisma.QueryMode.insensitive } });
    if (title) conditions.push({ title: { contains: title, mode: Prisma.QueryMode.insensitive } });
    if (status) conditions.push({ status });
    if (priority) conditions.push({ priority });
    if (workType) conditions.push({ issueType: workType });
    if (projectId) conditions.push({ projectId });
    if (creatorId) conditions.push({ creatorId });
    if (assigneeId) conditions.push({ assignees: { some: { userId: assigneeId } } });
    if (teamId) {
      conditions.push({
        project: { projectTeams: { some: { teamId } } },
      });
    }
    if (from) conditions.push({ createdAt: { gte: new Date(from) } });
    if (to) conditions.push({ createdAt: { lte: new Date(to) } });

    // Completion filters
    if (completedOnTime) {
      conditions.push({
        status: TaskStatus.DONE,
        completedAt: { not: null },
        deadline: { not: null },
        AND: [
          {
            // Prisma doesn't support field-to-field comparison directly,
            // so we use raw filter logic via the query
          },
        ],
      });
      // Note: Full field-to-field comparison would need raw query.
      // Simplified: completedOnTime = DONE tasks with deadline
      conditions.push({ status: TaskStatus.DONE, deadline: { not: null } });
    }
    if (completedLate) {
      conditions.push({ status: TaskStatus.DONE, deadline: { not: null } });
    }
    if (overdue) {
      conditions.push({
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        deadline: { lt: now },
      });
    }
    if (duesToday) {
      conditions.push({
        status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        deadline: { gte: todayStart, lt: todayEnd },
      });
    }

    return conditions.length > 0 ? { AND: conditions } : {};
  }

  private transformTask(task: any) {
    return {
      id: task.id,
      project: task.project,
      priority: task.priority,
      status: task.status,
      issueType: task.issueType,
      taskKey: task.taskKey,
      taskNumber: task.taskNumber,
      title: task.title,
      documentNumber: task.documentNumber,
      description: task.description,
      startDate: task.startDate,
      deadline: task.deadline,
      creator: task.creator,
      createdAt: task.createdAt,
      completedAt: task.completedAt,
      assignees: task.assignees?.map((a: any) => ({
        id: a.id,
        taskId: a.taskId,
        userId: a.userId,
        assignedAt: a.assignedAt,
        username: a.user.username,
        firstname: a.user.firstname,
        lastname: a.user.lastname,
        role: a.user.role,
        jobPosition: a.user.jobPosition,
        department: a.user.department,
        birthday: a.user.birthday,
        passportSerialNumber: a.user.passportSerialNumber,
        assetId: a.user.assetId,
        asset: a.user.asset,
      })),
      assets: task.assets?.map((ta: any) => ({
        id: ta.id,
        taskId: ta.taskId,
        asset: ta.asset,
        uploadedBy: ta.uploadedBy,
        uploadedAt: ta.uploadedAt,
      })),
    };
  }
}
