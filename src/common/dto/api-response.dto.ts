import { ApiProperty } from '@nestjs/swagger';

export class ApiResponseDto {
  @ApiProperty({ description: 'Entity ID' })
  id: string;

  @ApiProperty({ description: 'Response message' })
  message: string;

  constructor(id: string, message: string) {
    this.id = id;
    this.message = message;
  }
}
