import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { CharactersService } from '../characters/characters.service';

@Injectable()
export class BattlesService {
  constructor(
    private prisma: PrismaService,
    private usersService: UsersService,
    private charactersService: CharactersService,
  ) {}

  async startBattle(player1Id: string, char1Id: string, char2Id: string, player2Id?: string) {
    const char1 = await this.charactersService.findOne(char1Id);
    const char2 = await this.charactersService.findOne(char2Id);

    const user = await this.prisma.user.findUnique({ where: { id: player1Id } });
    if (!user) throw new NotFoundException('User not found');
    if (char1.minLevel > user.level) throw new BadRequestException('Character level too high for you');

    const battle = await this.prisma.battle.create({
      data: {
        player1Id,
        player2Id: player2Id || 'machine',
        char1Id,
        char2Id,
        log: [`⚔️ ¡La batalla comienza! ${char1.name} vs ${char2.name}`],
        status: 'ongoing',
      },
    });

    return { battle, char1, char2 };
  }

  async finishBattle(battleId: string, winnerId: string, loserId: string | null, log: string[]) {
    await this.prisma.battle.update({
      where: { id: battleId },
      data: { log, status: 'finished', winnerId },
    });

    if (winnerId && winnerId !== 'machine') {
      await this.usersService.recordBattleResult(winnerId, loserId);
    }
  }

  async getBattleHistory(userId: string) {
    return this.prisma.battle.findMany({
      where: { OR: [{ player1Id: userId }, { player2Id: userId }] },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async getAllBattles() {
    return this.prisma.battle.findMany({ orderBy: { createdAt: 'desc' } });
  }
}
