import { Injectable, NotFoundException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../prisma/prisma.service';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class AssetsService {
  private readonly uploadDir: string;

  constructor(private readonly prisma: PrismaService) {
    // Fayllar saqlanadigan papka: backend/uploads/
    this.uploadDir = path.join(process.cwd(), 'uploads');

    // Papka mavjud bo'lmasa yaratish
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  async upload(file: Express.Multer.File) {
    const fileExtension = file.originalname.split('.').pop();
    const uniqueName = `${uuidv4()}.${fileExtension}`;
    const filePath = path.join(this.uploadDir, uniqueName);

    // Faylni diskka yozish
    fs.writeFileSync(filePath, file.buffer);

    // URL — serverdagi yo'l
    const url = `/uploads/${uniqueName}`;

    // Database ga saqlash
    const asset = await this.prisma.asset.create({
      data: {
        s3Key: uniqueName,
        fileName: file.originalname,
        contentType: file.mimetype,
        url,
      },
    });

    return { id: asset.id };
  }

  async findById(id: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Asset not found');
    return asset;
  }

  async getFilePath(id: string): Promise<string> {
    const asset = await this.findById(id);
    const filePath = path.join(this.uploadDir, asset.s3Key);

    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('File not found on disk');
    }

    return filePath;
  }

  async remove(id: string) {
    const asset = await this.findById(id);
    const filePath = path.join(this.uploadDir, asset.s3Key);

    // Diskdan o'chirish
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Database dan o'chirish
    await this.prisma.asset.delete({ where: { id } });
  }
}
