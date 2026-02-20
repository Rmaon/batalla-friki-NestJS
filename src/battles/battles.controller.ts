import { Controller, Post, Get, Body, UseGuards, Request } from '@nestjs/common';
import { BattlesService } from './battles.service';
import { AuthGuard } from '@nestjs/passport';
import { IsString, IsOptional } from 'class-validator';

class StartBattleDto {
  @IsString()
  char1Id: string;

  @IsString()
  char2Id: string;

  @IsOptional()
  @IsString()
  player2Id?: string;
}

@UseGuards(AuthGuard('jwt'))
@Controller('battles')
export class BattlesController {
  constructor(private battlesService: BattlesService) {}

  @Post('start')
  start(@Request() req, @Body() dto: StartBattleDto) {
    return this.battlesService.startBattle(req.user.id, dto.char1Id, dto.char2Id, dto.player2Id);
  }

  @Get('history')
  history(@Request() req) {
    return this.battlesService.getBattleHistory(req.user.id);
  }

  @Get()
  all() {
    return this.battlesService.getAllBattles();
  }
}
