import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, JobPosition } from '@prisma/client';

export class CreateUserDto {
  @ApiProperty({ minLength: 3 })
  @IsString()
  @MinLength(3)
  firstname: string;

  @ApiProperty({ minLength: 3 })
  @IsString()
  @MinLength(3)
  lastname: string;

  @ApiPropertyOptional({ example: 'AA1234567' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}\d{7}$/, { message: 'Passport format: AA1234567' })
  passportSerialNumber?: string;

  @ApiProperty({ enum: Role })
  @IsEnum(Role)
  role: Role;

  @ApiProperty({ enum: JobPosition })
  @IsEnum(JobPosition)
  jobPosition: JobPosition;

  @ApiProperty({ description: 'Department UUID' })
  @IsUUID()
  departmentId: string;

  @ApiPropertyOptional({ example: '1995-06-15' })
  @IsOptional()
  @IsString()
  birthday?: string;

  @ApiPropertyOptional({ description: 'Profile image asset UUID' })
  @IsOptional()
  @IsUUID()
  assetId?: string;
}
