import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JobPosition, TaskStatus } from '@prisma/client';

@Injectable()
export class StatisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getEntityCounts() {
    const [usersCount, developersCount, teamsCount, projectsCount] =
      await Promise.all([
        this.prisma.user.count({ where: { deletedAt: null } }),
        this.prisma.user.count({
          where: {
            deletedAt: null,
            jobPosition: {
              in: [
                JobPosition.FULLSTACK_DEVELOPER,
                JobPosition.FRONTEND_DEVELOPER,
                JobPosition.BACKEND_DEVELOPER,
                JobPosition.ANDROID_DEVELOPER,
                JobPosition.IOS_DEVELOPER,
              ],
            },
          },
        }),
        this.prisma.team.count(),
        this.prisma.project.count(),
      ]);

    return { usersCount, developersCount, teamsCount, projectsCount };
  }

  async getTaskStatistics() {
    const now = new Date();

    const [
      totalTasksCount,
      completedTasksCount,
      inProgressTasksCount,
      cancelledTasksCount,
      allCompletedTasks,
      allInProgressTasks,
    ] = await Promise.all([
      this.prisma.task.count(),
      this.prisma.task.count({ where: { status: TaskStatus.DONE } }),
      this.prisma.task.count({ where: { status: TaskStatus.IN_PROGRESS } }),
      this.prisma.task.count({ where: { status: TaskStatus.CANCELLED } }),
      // Get completed tasks with deadline info for on-time/late calculation
      this.prisma.task.findMany({
        where: { status: TaskStatus.DONE, deadline: { not: null } },
        select: { completedAt: true, deadline: true },
      }),
      // Get in-progress tasks with deadline info
      this.prisma.task.findMany({
        where: { status: TaskStatus.IN_PROGRESS, deadline: { not: null } },
        select: { deadline: true },
      }),
    ]);

    // Calculate completed on time vs late
    let completedOnTimeCount = 0;
    let completedLateCount = 0;
    for (const task of allCompletedTasks) {
      if (task.completedAt && task.deadline) {
        if (task.completedAt <= task.deadline) {
          completedOnTimeCount++;
        } else {
          completedLateCount++;
        }
      }
    }

    // Calculate in-progress overdue vs on time
    let inProgressOverdueCount = 0;
    let inProgressOnTimeCount = 0;
    for (const task of allInProgressTasks) {
      if (task.deadline) {
        if (task.deadline < now) {
          inProgressOverdueCount++;
        } else {
          inProgressOnTimeCount++;
        }
      }
    }

    return {
      totalTasksCount,
      completedTasksCount,
      completedOnTimeCount,
      completedLateCount,
      inProgressTasksCount,
      inProgressOverdueCount,
      inProgressOnTimeCount,
      finishedTasksCount: completedTasksCount,
      cancelledTasksCount,
    };
  }
}
