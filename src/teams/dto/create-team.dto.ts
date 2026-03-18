import { IsArray, IsString, IsUUID, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTeamDto {
  @ApiProperty({ minLength: 2 })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ description: 'Team lead user UUID' })
  @IsUUID()
  leadId: string;

  @ApiProperty({ description: 'Member user UUIDs', type: [String] })
  @IsArray()
  @IsUUID(undefined, { each: true })
  memberIds: string[];
}
