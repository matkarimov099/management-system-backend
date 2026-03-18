import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserFilterDto } from './dto/user-filter.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { hashPassword, comparePassword } from '../common/utils/hash.util';
import { Prisma, UserStatus } from '@prisma/client';

// Common includes for user queries
const userInclude = {
  department: { select: { id: true, name: true } },
  asset: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // ==================== CRUD ====================

  async create(dto: CreateUserDto) {
    const username = await this.generateUsername(dto.firstname, dto.lastname);
    const defaultPassword = await hashPassword('default123');

    const user = await this.prisma.user.create({
      data: {
        username,
        password: defaultPassword,
        firstname: dto.firstname,
        lastname: dto.lastname,
        passportSerialNumber: dto.passportSerialNumber,
        role: dto.role,
        jobPosition: dto.jobPosition,
        departmentId: dto.departmentId,
        birthday: dto.birthday ? new Date(dto.birthday) : null,
        assetId: dto.assetId,
      },
    });

    return { id: user.id, message: 'User created successfully' };
  }

  async findAll(filter: UserFilterDto) {
    const {
      page = 1,
      limit = 10,
      search,
      username,
      firstname,
      lastname,
      role,
      teamId,
      jobPosition,
      status,
      departmentId,
    } = filter;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(search && {
        OR: [
          { firstname: { contains: search, mode: Prisma.QueryMode.insensitive } },
          { lastname: { contains: search, mode: Prisma.QueryMode.insensitive } },
          { username: { contains: search, mode: Prisma.QueryMode.insensitive } },
        ],
      }),
      ...(username && {
        username: { contains: username, mode: Prisma.QueryMode.insensitive },
      }),
      ...(firstname && {
        firstname: { contains: firstname, mode: Prisma.QueryMode.insensitive },
      }),
      ...(lastname && {
        lastname: { contains: lastname, mode: Prisma.QueryMode.insensitive },
      }),
      ...(role && { role }),
      ...(jobPosition && { jobPosition }),
      ...(status && { status }),
      ...(departmentId && { departmentId }),
      ...(teamId && {
        teamMembers: { some: { teamId } },
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: userInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    // Remove sensitive fields
    const sanitized = data.map(({ password, refreshToken, ...user }) => user);

    return { data: sanitized, total };
  }

  async update(id: string, dto: UpdateUserDto) {
    await this.ensureExists(id);

    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...dto,
        birthday: dto.birthday ? new Date(dto.birthday) : undefined,
      },
    });

    return { id: user.id, message: 'User updated successfully' };
  }

  async remove(id: string) {
    await this.ensureExists(id);

    // Soft delete
    await this.prisma.user.update({
      where: { id },
      data: {
        status: UserStatus.DELETED,
        deletedAt: new Date(),
      },
    });

    return { id, message: 'User deleted successfully' };
  }

  // ==================== USERNAME CHECK ====================

  async checkUsername(username: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    return !!user;
  }

  // ==================== PASSWORD ====================

  async updatePassword(userId: string, dto: UpdatePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isValid = await comparePassword(dto.currentPassword, user.password);
    if (!isValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashedPassword = await hashPassword(dto.newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { message: 'Password updated successfully', success: true };
  }

  // ==================== PROFILE ====================

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.ensureExists(userId);

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        firstname: dto.firstname,
        lastname: dto.lastname,
        passportSerialNumber: dto.passportSerialNumber,
        role: dto.role,
        jobPosition: dto.jobPosition,
        departmentId: dto.departmentId,
        birthday: dto.birthday ? new Date(dto.birthday) : null,
        assetId: dto.assetId,
      },
    });

    return { id: user.id, message: 'Profile updated successfully' };
  }

  // ==================== BIRTHDAYS ====================

  async getBirthdays(currentUserId: string) {
    const now = new Date();
    const currentMonth = now.getMonth() + 1; // 1-12

    // Get current user
    const currentUser = await this.prisma.user.findUnique({
      where: { id: currentUserId },
      include: userInclude,
    });

    // Get users whose birthday month matches current month
    const allUsers = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        birthday: { not: null },
      },
      include: userInclude,
      orderBy: { birthday: 'asc' },
    });

    // Filter by month (Prisma doesn't support EXTRACT directly)
    const birthdayUsers = allUsers
      .filter((u) => {
        if (!u.birthday) return false;
        return new Date(u.birthday).getMonth() + 1 === currentMonth;
      })
      .map(({ password, refreshToken, ...user }) => user);

    const sanitizedCurrent = currentUser
      ? (({ password, refreshToken, ...rest }) => rest)(currentUser)
      : null;

    return {
      currentUser: sanitizedCurrent,
      birthdayUsers,
    };
  }

  // ==================== HELPERS ====================

  async findByUsername(username: string) {
    return this.prisma.user.findUnique({ where: { username } });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: userInclude,
    });
  }

  private async ensureExists(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
  }

  private async generateUsername(
    firstname: string,
    lastname: string,
  ): Promise<string> {
    const base = `${firstname.toLowerCase().trim()}.${lastname.toLowerCase().trim()}`
      .replace(/[^a-z0-9.]/g, '');

    let username = base;
    let counter = 0;

    while (true) {
      const exists = await this.prisma.user.findUnique({
        where: { username },
        select: { id: true },
      });
      if (!exists) return username;
      counter++;
      username = `${base}${counter}`;
    }
  }
}
