import 'dotenv/config';
import { PrismaClient } from '../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcryptjs';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

const characters = [
  {
    name: 'Gandalf', hp: 120, maxHp: 120, attack: 25, defense: 8,
    level: 1, minLevel: 1, emoji: '🧙',
    description: 'El mago gris, sabio y poderoso',
    specialName: 'Tú no pasarás', specialDesc: 'Golpe de bastón que aturde al enemigo 2 turnos',
    specialDamage: 40, specialHeal: 0, specialEffect: 'stun',
  },
  {
    name: 'Aragorn', hp: 150, maxHp: 150, attack: 30, defense: 12,
    level: 2, minLevel: 1, emoji: '⚔️',
    description: 'Rey de Gondor, guerrero sin igual',
    specialName: 'Coraje del Rey', specialDesc: 'Ataque poderoso y se cura con la adrenalina',
    specialDamage: 45, specialHeal: 30, specialEffect: 'none',
  },
  {
    name: 'Vicentín', hp: 90, maxHp: 90, attack: 18, defense: 5,
    level: 1, minLevel: 1, emoji: '👶',
    description: 'Niño manchego con más peligro que un nunchaku',
    specialName: 'Gañanada Suprema',
    specialDesc: 'Insulto devastador que aturde 1 turno',
    specialDamage: 30, specialHeal: 0, specialEffect: 'stun',
  },
  {
    name: 'Joaquín Reyes', hp: 110, maxHp: 110, attack: 20, defense: 6,
    level: 1, minLevel: 1, emoji: '🎤',
    description: 'Maestro del humor absurdo',
    specialName: 'Celebriti',
    specialDesc: 'Imitación tan ridícula que confunde al enemigo',
    specialDamage: 25, specialHeal: 20, specialEffect: 'stun',
  },
  {
    name: 'Enjuto Mojamuto', hp: 70, maxHp: 70, attack: 22, defense: 4,
    level: 1, minLevel: 1, emoji: '💻',
    description: 'Friki del internet lento',
    specialName: 'Pantallazo Azul',
    specialDesc: 'Bloquea al enemigo 2 turnos',
    specialDamage: 35, specialHeal: 0, specialEffect: 'stun',
  },
  {
    name: 'El Doctor (Décimo)', hp: 130, maxHp: 130, attack: 28, defense: 8,
    level: 2, minLevel: 2, emoji: '🌀',
    description: 'Señor del Tiempo con gabardina y carisma',
    specialName: 'Regeneración',
    specialDesc: 'Se cura parcialmente y aumenta defensa temporalmente',
    specialDamage: 20, specialHeal: 50, specialEffect: 'shield',
  },
  {
    name: 'Dalek', hp: 140, maxHp: 140, attack: 35, defense: 10,
    level: 2, minLevel: 2, emoji: '🤖',
    description: 'Máquina genocida que solo quiere exterminar',
    specialName: 'EXTERMINATE',
    specialDesc: 'Rayo láser devastador',
    specialDamage: 45, specialHeal: 0, specialEffect: 'none',
  },
  {
    name: 'Chuck Norris', hp: 500, maxHp: 500, attack: 100, defense: 50,
    level: 5, minLevel: 4, emoji: '🥋',
    description: 'No tiene barra de vida, tiene barra de respeto',
    specialName: 'Patada Giratoria Infinita',
    specialDesc: 'Ignora defensa y aplica stun 2 turnos',
    specialDamage: 150, specialHeal: 0, specialEffect: 'stun',
  },
  {
    name: 'Darth Vader', hp: 260, maxHp: 260, attack: 45, defense: 20,
    level: 4, minLevel: 3, emoji: '🌑',
    description: 'Lord Sith del Imperio Galáctico',
    specialName: 'Asfixia de la Fuerza',
    specialDesc: 'Estrangula al enemigo y reduce su ataque',
    specialDamage: 60, specialHeal: 0, specialEffect: 'stun',
  },
  {
    name: 'Goku', hp: 300, maxHp: 300, attack: 55, defense: 18,
    level: 4, minLevel: 3, emoji: '🐉',
    description: 'Saiyan criado en la Tierra',
    specialName: 'Kamehameha',
    specialDesc: 'Rayo de energía que quema 3 turnos',
    specialDamage: 75, specialHeal: 0, specialEffect: 'burn',
  },
  {
    name: 'Batman', hp: 220, maxHp: 220, attack: 40, defense: 25,
    level: 3, minLevel: 2, emoji: '🦇',
    description: 'Detective oscuro con gadgets infinitos',
    specialName: 'Prep Time',
    specialDesc: 'Activa escudo y contraataca',
    specialDamage: 50, specialHeal: 0, specialEffect: 'shield',
  },
  {
    name: 'Spock', hp: 160, maxHp: 160, attack: 30, defense: 12,
    level: 2, minLevel: 2, emoji: '🖖',
    description: 'Lógico oficial científico vulcano',
    specialName: 'Saludo Vulcano',
    specialDesc: 'Ataque psíquico que aturde al enemigo',
    specialDamage: 40, specialHeal: 0, specialEffect: 'stun',
  },
  {
    name: 'Rick Sánchez', hp: 190, maxHp: 190, attack: 42, defense: 10,
    level: 3, minLevel: 3, emoji: '🧪',
    description: 'Científico interdimensional borracho',
    specialName: 'Portal Gun',
    specialDesc: 'Desaparece y vuelve causando daño masivo',
    specialDamage: 65, specialHeal: 0, specialEffect: 'none',
  },
  {
    name: 'Balrog', hp: 250, maxHp: 250, attack: 50, defense: 12,
    level: 5, minLevel: 4, emoji: '🔥',
    description: 'Demonio del mundo antiguo, fuego y sombra',
    specialName: 'Látigo de Fuego', specialDesc: 'Quema al enemigo y se cura con las llamas',
    specialDamage: 50, specialHeal: 40, specialEffect: 'burn',
  },
  {
    name: 'Gollum', hp: 60, maxHp: 60, attack: 15, defense: 4,
    level: 1, minLevel: 1, emoji: '💍',
    description: 'Mi tesoro... escurridizo y traicionero',
    specialName: 'Mi Tesoro', specialDesc: 'Ataque furtivo que aturde al descuidado enemigo',
    specialDamage: 25, specialHeal: 15, specialEffect: 'stun',
  },
];

async function main() {
  console.log('🌱 Seeding database...');

  await prisma.battle.deleteMany();
  await prisma.character.deleteMany();
  await prisma.user.deleteMany();

  for (const char of characters) {
    await prisma.character.create({ data: char });
  }
  console.log(`✅ ${characters.length} personajes creados`);

  const adminPwd = await bcrypt.hash('admin123', 10);
  await prisma.user.create({
    data: { username: 'admin', password: adminPwd, role: 'ADMIN', level: 10, xp: 999 },
  });

  const userPwd = await bcrypt.hash('user123', 10);
  await prisma.user.create({
    data: { username: 'player1', password: userPwd },
  });

  console.log('✅ Usuarios: admin/admin123 · player1/user123');
  console.log('🎉 ¡Seed completo!');
}

main().catch(console.error).finally(() => prisma.$disconnect());
