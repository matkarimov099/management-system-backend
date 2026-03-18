import {
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProjectDto {
  @ApiProperty({ minLength: 2 })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ minLength: 2, maxLength: 10, example: 'PRJ' })
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  key: string;

  @ApiProperty({ description: 'Department UUID' })
  @IsUUID()
  departmentId: string;

  @ApiProperty({ description: 'Team UUIDs', type: [String] })
  @IsArray()
  @IsUUID(undefined, { each: true })
  teamIds: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
