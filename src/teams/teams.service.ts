import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTeamDto } from './dto/create-team.dto';
import { UpdateTeamDto } from './dto/update-team.dto';
import { TeamFilterDto } from './dto/team-filter.dto';
import { TeamMemberFilterDto } from './dto/team-member-filter.dto';
import { Prisma } from '@prisma/client';

// Full team include with member details
const teamInclude = {
  members: {
    include: {
      user: {
        include: {
          department: { select: { id: true, name: true } },
          asset: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTeamDto) {
    const { name, leadId, memberIds } = dto;

    // Ensure lead is included in members
    const allMemberIds = [...new Set([leadId, ...memberIds])];

    const team = await this.prisma.team.create({
      data: {
        name,
        members: {
          create: allMemberIds.map((userId) => ({
            userId,
            isLead: userId === leadId,
          })),
        },
      },
    });

    return { id: team.id, message: 'Team created successfully' };
  }

  async findAll(filter: TeamFilterDto) {
    const { page = 1, limit = 10, name } = filter;

    const where: Prisma.TeamWhereInput = {
      ...(name && {
        name: { contains: name, mode: Prisma.QueryMode.insensitive },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.team.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: teamInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.team.count({ where }),
    ]);

    // Transform to match frontend expected shape
    const transformed = data.map((team) => ({
      id: team.id,
      name: team.name,
      createdAt: team.createdAt,
      members: team.members.map((m) => ({
        teamId: m.teamId,
        userId: m.userId,
        username: m.user.username,
        firstname: m.user.firstname,
        lastname: m.user.lastname,
        passportSerialNumber: m.user.passportSerialNumber,
        role: m.user.role,
        jobPosition: m.user.jobPosition,
        department: m.user.department,
        isLead: m.isLead,
        assetId: m.user.assetId,
        asset: m.user.asset,
      })),
    }));

    return { data: transformed, total };
  }

  async update(id: string, dto: UpdateTeamDto) {
    await this.ensureExists(id);

    const { name, leadId, memberIds } = dto;
    const allMemberIds = [...new Set([leadId, ...memberIds])];

    // Update team in transaction: delete old members, create new ones
    await this.prisma.$transaction([
      this.prisma.teamMember.deleteMany({ where: { teamId: id } }),
      this.prisma.team.update({
        where: { id },
        data: {
          name,
          members: {
            create: allMemberIds.map((userId) => ({
              userId,
              isLead: userId === leadId,
            })),
          },
        },
      }),
    ]);

    return { id, message: 'Team updated successfully' };
  }

  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.team.delete({ where: { id } });
    return { id, message: 'Team deleted successfully' };
  }

  // ==================== TEAM MEMBERS ====================

  async findMembers(filter: TeamMemberFilterDto) {
    const { page = 1, limit = 10, search, projectId, teamId } = filter;

    const where: Prisma.TeamMemberWhereInput = {
      ...(teamId && { teamId }),
      ...(projectId && {
        team: {
          projectTeams: { some: { projectId } },
        },
      }),
      ...(search && {
        user: {
          deletedAt: null,
          OR: [
            { firstname: { contains: search, mode: Prisma.QueryMode.insensitive } },
            { lastname: { contains: search, mode: Prisma.QueryMode.insensitive } },
            { username: { contains: search, mode: Prisma.QueryMode.insensitive } },
          ],
        },
      }),
      // Always exclude deleted users
      ...(!search && {
        user: { deletedAt: null },
      }),
    };

    const [members, total] = await Promise.all([
      this.prisma.teamMember.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            include: {
              department: { select: { id: true, name: true } },
              asset: true,
            },
          },
        },
      }),
      this.prisma.teamMember.count({ where }),
    ]);

    const data = members.map((m) => ({
      teamId: m.teamId,
      userId: m.userId,
      username: m.user.username,
      firstname: m.user.firstname,
      lastname: m.user.lastname,
      passportSerialNumber: m.user.passportSerialNumber,
      role: m.user.role,
      jobPosition: m.user.jobPosition,
      department: m.user.department,
      isLead: m.isLead,
      assetId: m.user.assetId,
      asset: m.user.asset,
    }));

    return { data, total };
  }

  // ==================== HELPERS ====================

  private async ensureExists(id: string) {
    const team = await this.prisma.team.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!team) {
      throw new NotFoundException('Team not found');
    }
  }
}
