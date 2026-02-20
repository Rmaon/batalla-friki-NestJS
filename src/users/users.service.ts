import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.user.findMany({
      select: { id: true, username: true, role: true, level: true, xp: true, wins: true, losses: true },
      orderBy: { wins: 'desc' },
    });
  }

  async getProfile(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, role: true, level: true, xp: true, wins: true, losses: true },
    });
  }

  async addXp(id: string, amount: number) {
    // O existe o lanzamos 404
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    const newXp = user.xp + amount;
    const newLevel = Math.floor(newXp / 100) + 1;

    return this.prisma.user.update({
      where: { id },
      data: { xp: newXp, level: newLevel },
    });
  }

  async recordBattleResult(winnerId: string, loserId: string | null) {
    await this.prisma.user.update({ where: { id: winnerId }, data: { wins: { increment: 1 } } });
    await this.addXp(winnerId, 10);
    if (loserId) {
      await this.prisma.user.update({ where: { id: loserId }, data: { losses: { increment: 1 } } });
    }
  }

  async getRanking() {
    return this.prisma.user.findMany({
      select: { id: true, username: true, level: true, xp: true, wins: true, losses: true },
      orderBy: [{ wins: 'desc' }, { xp: 'desc' }],
      take: 10,
    });
  }
}
