import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { BattlesService } from './battles.service';
import { CharactersService } from '../characters/characters.service';

interface BattleState {
  battleId: string;
  char1: any;
  char2: any;
  hp1: number;
  hp2: number;
  maxHp1: number;
  maxHp2: number;
  shield1: boolean;
  shield2: boolean;
  burned1: number;
  burned2: number;
  stunned1: number;
  stunned2: number;
  specialUsed1: boolean;
  specialUsed2: boolean;
  round: number;
  player1Id: string;
  player2Id: string | null;
  waitingForPlayer: boolean;
  isPvP: boolean;
  roomCode?: string;
  socket1Id?: string;
  socket2Id?: string;
  pendingAction1?: Action | null;
  pendingAction2?: Action | null;
}

interface WaitingRoom {
  roomCode: string;
  player1Id: string;
  char1Id: string;
  socket1Id: string;
}

type Action = 'attack' | 'defend' | 'special';

@WebSocketGateway({
  cors: {
    origin: (origin, cb) => cb(null, true),
    credentials: false,
  },
})
export class BattlesGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(BattlesGateway.name);
  private activeBattles = new Map<string, BattleState>();
  private pvpRooms = new Map<string, BattleState>();
  private waitingRooms = new Map<string, WaitingRoom>();
  private socketToRoom = new Map<string, string>();

  constructor(
    private battlesService: BattlesService,
    private charactersService: CharactersService,
  ) {
    this.logger.log('BattlesGateway initialized ✓');
  }

  handleConnection(client: Socket) {
    this.logger.log(`[WS] Client connected: ${client.id}`);
    client.emit('connected', { message: 'Conectado al servidor de batalla' });
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`[WS] Client disconnected: ${client.id}`);
    this.activeBattles.delete(client.id);

    const roomCode = this.socketToRoom.get(client.id);
    if (roomCode) {
      const room = this.pvpRooms.get(roomCode);
      if (room) {
        const otherSocketId = room.socket1Id === client.id ? room.socket2Id : room.socket1Id;
        if (otherSocketId) {
          this.server.to(otherSocketId).emit('opponentDisconnected', {
            message: 'Tu rival se ha desconectado. La batalla ha terminado.',
          });
        }
        this.pvpRooms.delete(roomCode);
      }
      this.waitingRooms.delete(roomCode);
      this.socketToRoom.delete(client.id);
    }
  }

  // PvE: INICIAR BATALLA
  @SubscribeMessage('startBattle')
  async handleStartBattle(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { player1Id: string; char1Id: string; char2Id: string; player2Id?: string },
  ) {
    try {
      const { battle, char1, char2 } = await this.battlesService.startBattle(
        data.player1Id,
        data.char1Id,
        data.char2Id,
        data.player2Id,
      );

      const state: BattleState = {
        battleId: battle.id,
        char1, char2,
        hp1: char1.hp, hp2: char2.hp,
        maxHp1: char1.maxHp, maxHp2: char2.maxHp,
        shield1: false, shield2: false,
        burned1: 0, burned2: 0,
        stunned1: 0, stunned2: 0,
        specialUsed1: false, specialUsed2: false,
        round: 1,
        player1Id: data.player1Id,
        player2Id: data.player2Id || null,
        waitingForPlayer: true,
        isPvP: false,
      };

      this.activeBattles.set(client.id, state);

      client.emit('battleStarted', {
        battleId: battle.id,
        char1: this.publicChar(char1),
        char2: this.publicChar(char2),
        hp1: state.hp1,
        hp2: state.hp2,
        maxHp1: state.maxHp1,
        maxHp2: state.maxHp2,
      });

      this.emitTurnStart(client, state);
    } catch (err) {
      this.logger.error(`startBattle error: ${err.message}`);
      client.emit('battleError', { message: err.message });
    }
  }

  // PvE: ACCIÓN DEL JUGADOR
  @SubscribeMessage('playerAction')
  async handlePlayerAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { action: Action },
  ) {
    try {
      const state = this.activeBattles.get(client.id);
      if (!state) return client.emit('battleError', { message: 'No hay batalla activa' });
      if (!state.waitingForPlayer) return client.emit('battleError', { message: 'No es tu turno' });

      state.waitingForPlayer = false;
      const log: string[] = [];

      this.resolveAction('player', data.action, state, log);
      if (state.hp2 <= 0) { await this.endBattle(client, state, 'player', log); return; }

      const machineAction = this.chooseMachineAction(state);
      this.resolveAction('machine', machineAction, state, log);
      if (state.hp1 <= 0) { await this.endBattle(client, state, 'machine', log); return; }

      this.applyDoT(state, log);
      if (state.hp1 <= 0) { await this.endBattle(client, state, 'machine', log); return; }
      if (state.hp2 <= 0) { await this.endBattle(client, state, 'player', log); return; }

      state.shield1 = false;
      state.shield2 = false;
      state.round++;
      state.waitingForPlayer = true;

      client.emit('turnResult', {
        round: state.round - 1,
        log,
        hp1: state.hp1,
        hp2: state.hp2,
        maxHp1: state.maxHp1,
        maxHp2: state.maxHp2,
        playerAction: { action: data.action },
        machineAction: { action: machineAction },
        statusEffects: {
          burned1: state.burned1, burned2: state.burned2,
          stunned1: state.stunned1, stunned2: state.stunned2,
          shield1: state.shield1, shield2: state.shield2,
        },
        specialUsed1: state.specialUsed1,
      });

      this.emitTurnStart(client, state);
    } catch (err) {
      this.logger.error(`playerAction error: ${err.message}`);
      client.emit('battleError', { message: err.message });
    }
  }

  // PvP: LISTAR SALAS EN ESPERA
  @SubscribeMessage('getRooms')
  handleGetRooms(@ConnectedSocket() client: Socket) {
    const rooms = Array.from(this.waitingRooms.values()).map(r => ({
      roomCode: r.roomCode,
      hostPlayerId: r.player1Id,
    }));

    client.emit('roomsList', { rooms });
  }

  // PvP: CANCELAR SALA (host)
  @SubscribeMessage('cancelRoom')
  handleCancelRoom(@ConnectedSocket() client: Socket) {
    const roomCode = this.socketToRoom.get(client.id);
    if (!roomCode) return client.emit('battleError', { message: 'No tienes sala para cancelar.' });

    const waiting = this.waitingRooms.get(roomCode);
    if (!waiting) return client.emit('battleError', { message: 'La sala ya no existe o ya empezó.' });

    // Solo el host puede cancelarla
    if (waiting.socket1Id !== client.id) {
      return client.emit('battleError', { message: 'Solo el creador puede cancelar la sala.' });
    }

    this.waitingRooms.delete(roomCode);
    this.socketToRoom.delete(client.id);
    client.leave(roomCode);

    client.emit('roomCancelled', { roomCode, message: 'Sala cancelada.' });

    // (opcional) avisar a todos para refrescar lista
    this.server.emit('roomsUpdated');
  }

  // PvP: CREAR SALA
  @SubscribeMessage('createRoom')
  async handleCreateRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; charId: string },
  ) {
    try {
      await this.charactersService.findOne(data.charId);

      const roomCode = this.generateRoomCode();
      const waiting: WaitingRoom = {
        roomCode,
        player1Id: data.playerId,
        char1Id: data.charId,
        socket1Id: client.id,
      };

      this.waitingRooms.set(roomCode, waiting);
      this.socketToRoom.set(client.id, roomCode);

      client.join(roomCode);
      client.emit('roomCreated', {
        roomCode,
        message: `Sala creada. Comparte el código: ${roomCode}`,
      });
      this.server.emit('roomsUpdated');
      this.logger.log(`Room created: ${roomCode} by ${data.playerId}`);
    } catch (err) {
      this.logger.error(`createRoom error: ${err.message}`);
      client.emit('battleError', { message: err.message });
    }
  }

  // PvP: UNIRSE A SALA
  @SubscribeMessage('joinRoom')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId: string; charId: string; roomCode: string },
  ) {
    try {
      const roomCode = data.roomCode.toUpperCase().trim();
      const waiting = this.waitingRooms.get(roomCode);

      if (!waiting) {
        return client.emit('battleError', { message: `Sala "${roomCode}" no encontrada o ya comenzó.` });
      }
      if (waiting.player1Id === data.playerId) {
        return client.emit('battleError', { message: 'No puedes unirte a tu propia sala.' });
      }

      const { battle, char1, char2 } = await this.battlesService.startBattle(
        waiting.player1Id,
        waiting.char1Id,
        data.charId,
        data.playerId,
      );

      const state: BattleState = {
        battleId: battle.id,
        char1, char2,
        hp1: char1.hp, hp2: char2.hp,
        maxHp1: char1.maxHp, maxHp2: char2.maxHp,
        shield1: false, shield2: false,
        burned1: 0, burned2: 0,
        stunned1: 0, stunned2: 0,
        specialUsed1: false, specialUsed2: false,
        round: 1,
        player1Id: waiting.player1Id,
        player2Id: data.playerId,
        waitingForPlayer: true,
        isPvP: true,
        roomCode,
        socket1Id: waiting.socket1Id,
        socket2Id: client.id,
        pendingAction1: null,
        pendingAction2: null,
      };

      this.waitingRooms.delete(roomCode);
      this.pvpRooms.set(roomCode, state);
      this.socketToRoom.set(client.id, roomCode);

      client.join(roomCode);

      const publicState = {
        battleId: battle.id,
        char1: this.publicChar(char1),
        char2: this.publicChar(char2),
        hp1: state.hp1,
        hp2: state.hp2,
        maxHp1: state.maxHp1,
        maxHp2: state.maxHp2,
      };

      this.server.to(waiting.socket1Id).emit('pvpBattleStarted', {
        ...publicState,
        myChar: this.publicChar(char1),
        opponentChar: this.publicChar(char2),
        mySlot: 1,
        opponentName: data.playerId,
      });

      client.emit('pvpBattleStarted', {
        ...publicState,
        myChar: this.publicChar(char2),
        opponentChar: this.publicChar(char1),
        mySlot: 2,
        opponentName: waiting.player1Id,
      });

      this.emitPvpTurnStart(state);
      this.server.emit('roomsUpdated');
      this.logger.log(`PvP battle started in room ${roomCode}`);
    } catch (err) {
      this.logger.error(`joinRoom error: ${err.message}`);
      client.emit('battleError', { message: err.message });
    }
  }

  // PvP: ACCIÓN
  @SubscribeMessage('pvpAction')
  async handlePvpAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { action: Action },
  ) {
    try {
      const roomCode = this.socketToRoom.get(client.id);
      if (!roomCode) return client.emit('battleError', { message: 'No estás en ninguna sala.' });

      const state = this.pvpRooms.get(roomCode);
      if (!state) return client.emit('battleError', { message: 'La batalla no está activa.' });

      const isPlayer1 = client.id === state.socket1Id;
      const isPlayer2 = client.id === state.socket2Id;

      if (!isPlayer1 && !isPlayer2) return client.emit('battleError', { message: 'No eres parte de esta batalla.' });

      if (isPlayer1) {
        if (state.pendingAction1 !== null) return client.emit('battleError', { message: 'Ya enviaste tu acción este turno.' });
        state.pendingAction1 = data.action;
        client.emit('pvpActionReceived', { message: 'Acción registrada. Esperando al rival...' });
      } else {
        if (state.pendingAction2 !== null) return client.emit('battleError', { message: 'Ya enviaste tu acción este turno.' });
        state.pendingAction2 = data.action;
        client.emit('pvpActionReceived', { message: 'Acción registrada. Esperando al rival...' });
      }

      if (state.pendingAction1 !== null && state.pendingAction2 !== null) {
        await this.resolvePvpTurn(state);
      }
    } catch (err) {
      this.logger.error(`pvpAction error: ${err.message}`);
      client.emit('battleError', { message: err.message });
    }
  }

  private async resolvePvpTurn(state: BattleState) {
    const action1 = state.pendingAction1 as Action;
    const action2 = state.pendingAction2 as Action;
    const log: string[] = [];

    state.pendingAction1 = null;
    state.pendingAction2 = null;

    this.resolveAction('player', action1, state, log);
    if (state.hp2 <= 0) { await this.endPvpBattle(state, 1, log); return; }

    this.resolveAction('machine', action2, state, log);
    if (state.hp1 <= 0) { await this.endPvpBattle(state, 2, log); return; }

    this.applyDoT(state, log);
    if (state.hp1 <= 0) { await this.endPvpBattle(state, 2, log); return; }
    if (state.hp2 <= 0) { await this.endPvpBattle(state, 1, log); return; }

    state.shield1 = false;
    state.shield2 = false;
    state.round++;

    const turnResult = {
      round: state.round - 1,
      log,
      hp1: state.hp1,
      hp2: state.hp2,
      maxHp1: state.maxHp1,
      maxHp2: state.maxHp2,
      action1,
      action2,
      statusEffects: {
        burned1: state.burned1, burned2: state.burned2,
        stunned1: state.stunned1, stunned2: state.stunned2,
        shield1: state.shield1, shield2: state.shield2,
      },
      specialUsed1: state.specialUsed1,
      specialUsed2: state.specialUsed2,
    };

    this.server.to(state.socket1Id).emit('pvpTurnResult', {
      ...turnResult,
      myAction: action1, opponentAction: action2,
      myHp: state.hp1, opponentHp: state.hp2,
      myMaxHp: state.maxHp1, opponentMaxHp: state.maxHp2,
      mySlot: 1,
      specialUsedMe: state.specialUsed1,
      specialUsedOpponent: state.specialUsed2,
    });

    this.server.to(state.socket2Id).emit('pvpTurnResult', {
      ...turnResult,
      myAction: action2, opponentAction: action1,
      myHp: state.hp2, opponentHp: state.hp1,
      myMaxHp: state.maxHp2, opponentMaxHp: state.maxHp1,
      mySlot: 2,
      specialUsedMe: state.specialUsed2,
      specialUsedOpponent: state.specialUsed1,
    });

    this.emitPvpTurnStart(state);
  }

  private async endPvpBattle(state: BattleState, winnerSlot: 1 | 2, log: string[]) {
    const winnerChar = winnerSlot === 1 ? state.char1 : state.char2;
    log.push(`🏆 ¡${winnerChar.name} gana la batalla en el turno ${state.round}!`);

    this.pvpRooms.delete(state.roomCode);
    if (state.socket1Id) this.socketToRoom.delete(state.socket1Id);
    if (state.socket2Id) this.socketToRoom.delete(state.socket2Id);

    const baseEnd = {
      winner: winnerChar.name,
      hp1Final: Math.max(0, state.hp1),
      hp2Final: Math.max(0, state.hp2),
      rounds: state.round,
      log,
    };

    this.server.to(state.socket1Id).emit('pvpBattleEnd', { ...baseEnd, youWon: winnerSlot === 1 });
    this.server.to(state.socket2Id).emit('pvpBattleEnd', { ...baseEnd, youWon: winnerSlot === 2 });

    try {
      const winnerId = winnerSlot === 1 ? state.player1Id : state.player2Id;
      const loserId = winnerSlot === 1 ? state.player2Id : state.player1Id;
      await this.battlesService.finishBattle(state.battleId, winnerId, loserId, log);
    } catch (e) {
      this.logger.error('Error saving PvP battle result:', e.message);
    }
  }

  private emitPvpTurnStart(state: BattleState) {
    this.server.to(state.socket1Id).emit('pvpTurnStart', {
      round: state.round,
      myHp: state.hp1, opponentHp: state.hp2,
      myMaxHp: state.maxHp1, opponentMaxHp: state.maxHp2,
      mySlot: 1,
      specialAvailable: !state.specialUsed1,
      statusEffects: {
        burned1: state.burned1, burned2: state.burned2,
        stunned1: state.stunned1, stunned2: state.stunned2,
        shield1: state.shield1, shield2: state.shield2,
      },
    });

    this.server.to(state.socket2Id).emit('pvpTurnStart', {
      round: state.round,
      myHp: state.hp2, opponentHp: state.hp1,
      myMaxHp: state.maxHp2, opponentMaxHp: state.maxHp1,
      mySlot: 2,
      specialAvailable: !state.specialUsed2,
      statusEffects: {
        burned1: state.burned1, burned2: state.burned2,
        stunned1: state.stunned1, stunned2: state.stunned2,
        shield1: state.shield1, shield2: state.shield2,
      },
    });
  }

  private resolveAction(who: 'player' | 'machine', action: Action, state: BattleState, log: string[]): void {
    const isPlayer = who === 'player';
    const attacker = isPlayer ? state.char1 : state.char2;
    const defender = isPlayer ? state.char2 : state.char1;
    const stunned = isPlayer ? state.stunned1 : state.stunned2;

    if (stunned > 0) {
      if (isPlayer) state.stunned1--;
      else state.stunned2--;
      log.push(`💫 ${attacker.name} está aturdido y pierde el turno!`);
      return;
    }

    switch (action) {
      case 'attack': {
        const raw = Math.floor(attacker.attack * (0.85 + Math.random() * 0.3));
        const shield = isPlayer ? state.shield2 : state.shield1;
        const defBonus = shield ? defender.defense * 2 : defender.defense;
        const damage = Math.max(1, raw - defBonus);
        if (isPlayer) state.hp2 = Math.max(0, state.hp2 - damage);
        else state.hp1 = Math.max(0, state.hp1 - damage);
        log.push(`⚔️ ${attacker.name} ataca por ${damage} de daño! (${defender.name} HP: ${isPlayer ? state.hp2 : state.hp1})`);
        break;
      }
      case 'defend': {
        const healAmt = Math.floor((isPlayer ? state.maxHp1 : state.maxHp2) * 0.08);
        if (isPlayer) { state.shield1 = true; state.hp1 = Math.min(state.maxHp1, state.hp1 + healAmt); }
        else { state.shield2 = true; state.hp2 = Math.min(state.maxHp2, state.hp2 + healAmt); }
        log.push(`🛡️ ${attacker.name} se defiende! Escudo activo y recupera ${healAmt} HP. (HP: ${isPlayer ? state.hp1 : state.hp2})`);
        break;
      }
      case 'special': {
        const alreadyUsed = isPlayer ? state.specialUsed1 : state.specialUsed2;
        if (alreadyUsed) { this.resolveAction(who, 'attack', state, log); return; }

        if (isPlayer) state.specialUsed1 = true;
        else state.specialUsed2 = true;

        let parts: string[] = [`⚡ ${attacker.name} usa [${attacker.specialName}]!`];

        if (attacker.specialDamage > 0) {
          const defBonus = isPlayer ? state.char2.defense : state.char1.defense;
          const damage = Math.max(1, attacker.specialDamage - Math.floor(defBonus * 0.5));
          if (isPlayer) state.hp2 = Math.max(0, state.hp2 - damage);
          else state.hp1 = Math.max(0, state.hp1 - damage);
          parts.push(`${damage} daño.`);
        }
        if (attacker.specialHeal > 0) {
          if (isPlayer) state.hp1 = Math.min(state.maxHp1, state.hp1 + attacker.specialHeal);
          else state.hp2 = Math.min(state.maxHp2, state.hp2 + attacker.specialHeal);
          parts.push(`+${attacker.specialHeal} HP.`);
        }

        const eff = attacker.specialEffect;
        if (eff === 'stun') {
          if (isPlayer) state.stunned2 = 2; else state.stunned1 = 2;
          parts.push(`💫 ${defender.name} aturdido 2 turnos!`);
        } else if (eff === 'burn') {
          if (isPlayer) state.burned2 = 3; else state.burned1 = 3;
          parts.push(`🔥 ${defender.name} en llamas 3 turnos!`);
        } else if (eff === 'shield') {
          if (isPlayer) state.shield1 = true; else state.shield2 = true;
          parts.push(`🛡️ Escudo activado!`);
        }

        parts.push(`(${defender.name} HP: ${isPlayer ? state.hp2 : state.hp1})`);
        log.push(parts.join(' '));
        break;
      }
    }
  }

  private chooseMachineAction(state: BattleState): Action {
    const hpPct = state.hp2 / state.maxHp2;
    if (!state.specialUsed2 && Math.random() < 0.28) return 'special';
    if (hpPct < 0.3 && Math.random() < 0.45) return 'defend';
    return Math.random() < 0.8 ? 'attack' : 'defend';
  }

  private applyDoT(state: BattleState, log: string[]) {
    if (state.burned1 > 0) {
      const dmg = Math.floor(state.maxHp1 * 0.06);
      state.hp1 = Math.max(0, state.hp1 - dmg);
      state.burned1--;
      log.push(`🔥 ${state.char1.name} sufre quemadura: ${dmg} daño! (HP: ${state.hp1})`);
    }
    if (state.burned2 > 0) {
      const dmg = Math.floor(state.maxHp2 * 0.06);
      state.hp2 = Math.max(0, state.hp2 - dmg);
      state.burned2--;
      log.push(`🔥 ${state.char2.name} sufre quemadura: ${dmg} daño! (HP: ${state.hp2})`);
    }
  }

  private async endBattle(client: Socket, state: BattleState, winner: 'player' | 'machine', log: string[]) {
    const winnerChar = winner === 'player' ? state.char1 : state.char2;
    log.push(`🏆 ¡${winnerChar.name} gana la batalla en el turno ${state.round}!`);
    this.activeBattles.delete(client.id);

    client.emit('battleEnd', {
      winner: winnerChar.name,
      winnerId: winner,
      hp1Final: Math.max(0, state.hp1),
      hp2Final: Math.max(0, state.hp2),
      rounds: state.round,
      log,
    });

    try {
      await this.battlesService.finishBattle(
        state.battleId,
        winner === 'player' ? state.player1Id : (state.player2Id || 'machine'),
        winner === 'player' ? (state.player2Id || null) : state.player1Id,
        log,
      );
    } catch (e) {
      this.logger.error('Error saving battle result:', e.message);
    }
  }

  private emitTurnStart(client: Socket, state: BattleState) {
    client.emit('turnStart', {
      round: state.round,
      hp1: state.hp1,
      hp2: state.hp2,
      specialAvailable: !state.specialUsed1,
      statusEffects: {
        burned1: state.burned1, burned2: state.burned2,
        stunned1: state.stunned1, stunned2: state.stunned2,
        shield1: state.shield1, shield2: state.shield2,
      },
    });
  }

  private publicChar(char: any) {
    return {
      id: char.id, name: char.name, emoji: char.emoji,
      hp: char.hp, maxHp: char.maxHp, attack: char.attack, defense: char.defense,
      specialName: char.specialName, specialDesc: char.specialDesc, specialEffect: char.specialEffect,
    };
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    if (this.waitingRooms.has(code) || this.pvpRooms.has(code)) return this.generateRoomCode();
    return code;
  }
}
