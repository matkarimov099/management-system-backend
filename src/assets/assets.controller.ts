import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { AssetsService } from './assets.service';

@ApiTags('Assets')
@ApiBearerAuth()
@Controller('assets')
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload a file' })
  upload(@UploadedFile() file: Express.Multer.File) {
    return this.assetsService.upload(file);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get/download asset by ID' })
  async findById(@Param('id') id: string, @Res() res: Response) {
    const asset = await this.assetsService.findById(id);
    const filePath = await this.assetsService.getFilePath(id);
    
    res.set({
      'Content-Type': asset.contentType,
      'Content-Disposition': `inline; filename="${asset.fileName}"`,
    });
    
    return res.sendFile(filePath);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete asset' })
  async remove(@Param('id') id: string) {
    await this.assetsService.remove(id);
  }
}
