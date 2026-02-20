import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCharacterDto, UpdateCharacterDto } from './characters.dto';

@Injectable()
export class CharactersService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.character.findMany({ orderBy: { minLevel: 'asc' } });
  }

  async findAvailable(userLevel: number) {
    return this.prisma.character.findMany({
      where: { minLevel: { lte: userLevel } },
      orderBy: { level: 'asc' },
    });
  }

  async findOne(id: string) {
    const char = await this.prisma.character.findUnique({ where: { id } });
    if (!char) throw new NotFoundException('Character not found');
    return char;
  }

  async create(dto: CreateCharacterDto) {
    return this.prisma.character.create({
      data: { ...dto, maxHp: dto.hp },
    });
  }

  async update(id: string, dto: UpdateCharacterDto) {
    await this.findOne(id);
    const updateData: any = { ...dto };
    if (dto.hp) updateData.maxHp = dto.hp;
    return this.prisma.character.update({ where: { id }, data: updateData });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.character.delete({ where: { id } });
  }
}
