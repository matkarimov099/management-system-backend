import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectFilterDto } from './dto/project-filter.dto';
import { Prisma } from '@prisma/client';

const projectInclude = {
  department: { select: { id: true, name: true } },
  projectTeams: {
    include: {
      team: { select: { id: true, name: true } },
    },
  },
} as const;

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateProjectDto) {
    const { name, key, departmentId, teamIds, description } = dto;

    const project = await this.prisma.project.create({
      data: {
        name,
        key: key.toUpperCase(),
        departmentId,
        description,
        projectTeams: {
          create: teamIds.map((teamId) => ({ teamId })),
        },
      },
    });

    return { id: project.id, message: 'Project created successfully' };
  }

  async findAll(filter: ProjectFilterDto) {
    const { page = 1, limit = 10, name, key, departmentId, teamId } = filter;

    const where: Prisma.ProjectWhereInput = {
      ...(name && {
        name: { contains: name, mode: Prisma.QueryMode.insensitive },
      }),
      ...(key && {
        key: { contains: key, mode: Prisma.QueryMode.insensitive },
      }),
      ...(departmentId && { departmentId }),
      ...(teamId && {
        projectTeams: { some: { teamId } },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: projectInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.project.count({ where }),
    ]);

    // Transform: flatten projectTeams to teams array
    const transformed = data.map((p) => ({
      id: p.id,
      createdAt: p.createdAt,
      name: p.name,
      key: p.key,
      department: p.department,
      description: p.description,
      teams: p.projectTeams.map((pt) => pt.team),
    }));

    return { data: transformed, total };
  }

  async update(id: string, dto: UpdateProjectDto) {
    await this.ensureExists(id);

    const { name, key, departmentId, teamIds, description } = dto;

    // Transaction: update project + replace teams
    await this.prisma.$transaction([
      this.prisma.projectTeam.deleteMany({ where: { projectId: id } }),
      this.prisma.project.update({
        where: { id },
        data: {
          name,
          key: key.toUpperCase(),
          departmentId,
          description,
          projectTeams: {
            create: teamIds.map((teamId) => ({ teamId })),
          },
        },
      }),
    ]);

    return { id, message: 'Project updated successfully' };
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.project.delete({ where: { id } });
    return { id, message: 'Project deleted successfully' };
  }

  async removeTeam(projectId: string, teamId: string) {
    const link = await this.prisma.projectTeam.findFirst({
      where: { projectId, teamId },
    });
    if (!link) {
      throw new NotFoundException('Team is not assigned to this project');
    }

    await this.prisma.projectTeam.delete({ where: { id: link.id } });
    return { id: projectId, message: 'Team removed from project successfully' };
  }

  private async ensureExists(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
  }
}
