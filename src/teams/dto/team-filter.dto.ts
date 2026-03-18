import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../common/dto/pagination.dto';

export class TeamFilterDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Filter by team name' })
  @IsOptional()
  @IsString()
  name?: string;
}
