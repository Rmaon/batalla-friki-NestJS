import { IsString, IsNumber, IsOptional, Min } from 'class-validator';

export class CreateCharacterDto {
  @IsString()
  name: string;

  @IsNumber() @Min(1)
  hp: number;

  @IsNumber() @Min(1)
  attack: number;

  @IsNumber() @Min(0)
  @IsOptional()
  defense?: number;

  @IsNumber() @Min(1)
  level: number;

  @IsNumber() @Min(1)
  minLevel: number;

  @IsOptional() @IsString()
  description?: string;

  @IsOptional() @IsString()
  emoji?: string;

  @IsOptional() @IsString()
  specialName?: string;

  @IsOptional() @IsString()
  specialDesc?: string;

  @IsOptional() @IsNumber()
  specialDamage?: number;

  @IsOptional() @IsNumber()
  specialHeal?: number;

  @IsOptional() @IsString()
  specialEffect?: string; // 'stun' | 'burn' | 'shield' | 'none'
}

export class UpdateCharacterDto {
  @IsOptional() @IsString()
  name?: string;

  @IsOptional() @IsNumber()
  hp?: number;

  @IsOptional() @IsNumber()
  attack?: number;

  @IsOptional() @IsNumber()
  defense?: number;

  @IsOptional() @IsNumber()
  level?: number;

  @IsOptional() @IsNumber()
  minLevel?: number;

  @IsOptional() @IsString()
  description?: string;

  @IsOptional() @IsString()
  emoji?: string;

  @IsOptional() @IsString()
  specialName?: string;

  @IsOptional() @IsString()
  specialDesc?: string;

  @IsOptional() @IsNumber()
  specialDamage?: number;

  @IsOptional() @IsNumber()
  specialHeal?: number;

  @IsOptional() @IsString()
  specialEffect?: string;
}
