import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { comparePassword, hashPassword } from '../common/utils/hash.util';
import { LoginDto } from './dto/login.dto';

export interface TokenPayload {
  sub: string;
  username: string;
  role: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiration: string;
  private readonly refreshExpiration: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    this.accessSecret = this.configService.get<string>('jwt.accessSecret')!;
    this.refreshSecret = this.configService.get<string>('jwt.refreshSecret')!;
    this.accessExpiration =
      this.configService.get<string>('jwt.accessExpiration') || '15m';
    this.refreshExpiration =
      this.configService.get<string>('jwt.refreshExpiration') || '7d';
  }

  /**
   * POST /auth/login
   * Validates credentials, generates token pair, stores hashed refresh token.
   */
  async login(loginDto: LoginDto): Promise<TokenPair> {
    const { username, password } = loginDto;

    // Find user by username (only non-deleted users)
    const user = await this.prisma.user.findFirst({
      where: {
        username,
        deletedAt: null,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid username or password');
    }

    // Compare password
    const isPasswordValid = await comparePassword(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid username or password');
    }

    // Generate token pair
    const tokens = await this.generateTokens({
      sub: user.id,
      username: user.username,
      role: user.role,
    });

    // Hash refresh token and store in DB
    await this.updateRefreshTokenHash(user.id, tokens.refreshToken);

    return tokens;
  }

  /**
   * POST /auth/logout
   * Clears the stored refresh token hash, invalidating the refresh token.
   */
  async logout(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: null },
    });
  }

  /**
   * POST /auth/refresh
   * Validates the refresh token, rotates the token pair.
   */
  async refresh(
    userId: string,
    refreshToken: string,
  ): Promise<TokenPair> {
    // Find user
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.refreshToken) {
      throw new ForbiddenException('Access denied');
    }

    // Compare provided refresh token against stored hash
    const isRefreshTokenValid = await comparePassword(
      refreshToken,
      user.refreshToken,
    );
    if (!isRefreshTokenValid) {
      throw new ForbiddenException('Access denied');
    }

    // Generate new token pair (rotation)
    const tokens = await this.generateTokens({
      sub: user.id,
      username: user.username,
      role: user.role,
    });

    // Update refresh token hash in DB
    await this.updateRefreshTokenHash(user.id, tokens.refreshToken);

    return tokens;
  }

  /**
   * GET /auth/me
   * Returns authenticated user with department, team (first team), and asset.
   */
  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        department: true,
        asset: true,
        teamMembers: {
          include: {
            team: true,
          },
          take: 1,
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Transform: extract first team from teamMembers relation
    const { teamMembers, password, refreshToken, deletedAt, ...userData } =
      user;

    const team = teamMembers[0]?.team
      ? { id: teamMembers[0].team.id, name: teamMembers[0].team.name }
      : null;

    return {
      ...userData,
      team,
    };
  }

  // ===================== Private Helpers =====================

  /**
   * Generate access + refresh token pair.
   */
  private async generateTokens(payload: TokenPayload): Promise<TokenPair> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.accessSecret,
        expiresIn: this.accessExpiration as any,
      }),
      this.jwtService.signAsync(payload, {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiration as any,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.parseExpirationToSeconds(this.accessExpiration),
    };
  }

  /**
   * Hash refresh token and store in user record.
   */
  private async updateRefreshTokenHash(
    userId: string,
    refreshToken: string,
  ): Promise<void> {
    const hashedToken = await hashPassword(refreshToken);
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: hashedToken },
    });
  }

  /**
   * Parse expiration string (e.g., '15m', '1h', '7d') to seconds.
   */
  private parseExpirationToSeconds(expiration: string): number {
    const match = expiration.match(/^(\d+)(s|m|h|d)$/);
    if (!match) return 900; // default 15 minutes

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 3600;
      case 'd':
        return value * 86400;
      default:
        return 900;
    }
  }
}
