import { registerAs } from '@nestjs/config';

export interface JwtConfig {
  accessSecret: string;
  refreshSecret: string;
  accessExpiration: string;
  refreshExpiration: string;
}

export default registerAs(
  'jwt',
  (): JwtConfig => ({
    accessSecret:
      process.env.JWT_ACCESS_SECRET ?? 'default-access-secret-change-me',
    refreshSecret:
      process.env.JWT_REFRESH_SECRET ?? 'default-refresh-secret-change-me',
    accessExpiration: process.env.JWT_ACCESS_EXPIRATION ?? '15m',
    refreshExpiration: process.env.JWT_REFRESH_EXPIRATION ?? '7d',
  }),
);
