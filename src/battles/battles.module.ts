import { Module } from '@nestjs/common';
import { BattlesService } from './battles.service';
import { BattlesController } from './battles.controller';
import { BattlesGateway } from './battles.gateway';
import { UsersModule } from '../users/users.module';
import { CharactersModule } from '../characters/characters.module';

@Module({
  imports: [UsersModule, CharactersModule],
  providers: [BattlesService, BattlesGateway],
  controllers: [BattlesController],
})
export class BattlesModule {}
