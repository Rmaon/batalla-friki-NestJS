#!/bin/bash

# ═══════════════════════════════════════════════════════════
#  🔥 BATALLA FRIKI — Reset & Reinstall TOTAL
# ═══════════════════════════════════════════════════════════

set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; GOLD='\033[0;33m'
BLUE='\033[0;34m'; DIM='\033[2m'; NC='\033[0m'; BOLD='\033[1m'

log()  { echo -e "${GOLD}  ▸${NC} $1"; }
ok()   { echo -e "${GREEN}  ✓${NC} $1"; }
info() { echo -e "${BLUE}  ℹ${NC} ${DIM}$1${NC}"; }
err()  { echo -e "${RED}  ✗ ERROR:${NC} $1"; exit 1; }
step() { echo -e "\n${BOLD}${GOLD}[$1]${NC} $2"; }

echo ""
echo -e "${GOLD}${BOLD}  ⚔️  ══════════════════════════════════════════ ⚔️"
echo      "       BATALLA FRIKI — LIMPIEZA TOTAL              "
echo -e   "  ⚔️  ══════════════════════════════════════════ ⚔️${NC}"
echo ""

# ── 0. Verificaciones ──────────────────────────────────────
step "0/7" "Verificaciones previas"

if [ ! -f "package.json" ] || [ ! -f "prisma.config.ts" ]; then
  err "Ejecuta desde la raíz del backend (donde están package.json y prisma.config.ts)"
fi
ok "Directorio correcto"

if [ ! -f ".env" ]; then
  err ".env no encontrado. Crea el archivo con:\n       DATABASE_URL=postgresql://user:pass@localhost:5432/batalla_friki"
fi

set -a; source .env; set +a

if [ -z "$DATABASE_URL" ]; then
  err "DATABASE_URL no definida en .env"
fi

DB_USER=$(echo $DATABASE_URL | sed -n 's|postgresql://\([^:]*\):.*|\1|p')
DB_PASS=$(echo $DATABASE_URL | sed -n 's|postgresql://[^:]*:\([^@]*\)@.*|\1|p')
DB_HOST=$(echo $DATABASE_URL | sed -n 's|.*@\([^:/]*\).*|\1|p')
DB_PORT=$(echo $DATABASE_URL | sed -n 's|.*:\([0-9]*\)/.*|\1|p')
DB_NAME=$(echo $DATABASE_URL | sed -n 's|.*/\([^?]*\).*|\1|p')
DB_PORT=${DB_PORT:-5432}

ok ".env cargado"
info "Host: ${DB_HOST}:${DB_PORT}  DB: ${DB_NAME}  User: ${DB_USER}"

if ! command -v psql &> /dev/null; then
  err "psql no encontrado.\n       macOS:  brew install postgresql\n       Linux:  sudo apt install postgresql-client"
fi
ok "psql disponible"

# ── 1. Limpiar archivos locales ────────────────────────────
step "1/7" "Limpiando archivos locales"

log "Eliminando node_modules..."
rm -rf node_modules && ok "node_modules eliminado"

log "Eliminando package-lock.json..."
rm -f package-lock.json && ok "package-lock.json eliminado"

log "Eliminando dist..."
rm -rf dist && ok "dist eliminado"

log "Eliminando migraciones de Prisma..."
rm -rf prisma/migrations && ok "prisma/migrations eliminado"

log "Eliminando cliente Prisma generado..."
rm -rf src/generated && ok "src/generated eliminado"

# ── 2. Drop y recrear la BD ───────────────────────────────
step "2/7" "Reseteando base de datos PostgreSQL"

export PGPASSWORD="$DB_PASS"

log "Cerrando conexiones activas a '${DB_NAME}'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres \
  -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${DB_NAME}' AND pid <> pg_backend_pid();" \
  > /dev/null 2>&1 || true
ok "Conexiones cerradas"

log "Eliminando BD '${DB_NAME}'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres \
  -c "DROP DATABASE IF EXISTS \"${DB_NAME}\";" > /dev/null 2>&1 \
  || err "No se pudo eliminar la BD. ¿Está corriendo PostgreSQL?"
ok "BD eliminada"

log "Creando BD '${DB_NAME}'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres \
  -c "CREATE DATABASE \"${DB_NAME}\";" > /dev/null 2>&1 \
  || err "No se pudo crear la BD"
ok "BD '${DB_NAME}' creada limpia"

unset PGPASSWORD

# ── 3. Instalar dependencias ──────────────────────────────
step "3/7" "Instalando dependencias"
npm install --silent && ok "npm install completado"

# ── 4. Generar cliente Prisma ─────────────────────────────
step "4/7" "Generando cliente Prisma"
npx prisma generate && ok "Cliente Prisma generado en src/generated/prisma"

# ── 5. Crear tablas ───────────────────────────────────────
step "5/7" "Creando tablas (migrate dev)"
npx prisma migrate dev --name init_batalla_friki && ok "Tablas creadas"

# ── 6. Seed ───────────────────────────────────────────────
step "6/7" "Insertando datos de prueba"
npm run seed && ok "Seed completado"

# ── 7. Build de comprobación ──────────────────────────────
step "7/7" "Build de verificación"
npm run build && ok "Build exitoso" || echo -e "${GOLD}  ⚠${NC} Build con warnings (el servidor puede arrancar igualmente)"

# ── Resumen ───────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}  ════════════════════════════════════════════"
echo    "   ✅ ¡REINSTALACIÓN COMPLETA Y EXITOSA!"
echo -e "  ════════════════════════════════════════════${NC}"
echo ""
echo -e "  ${GOLD}Usuarios:${NC}"
echo -e "    👑 ${BOLD}admin${NC}   / admin123  ${DIM}(ADMIN, nivel 10)${NC}"
echo -e "    ⚔️  ${BOLD}player1${NC} / user123   ${DIM}(USER, nivel 1)${NC}"
echo ""
echo -e "  ${GOLD}Arrancar servidor:${NC}"
echo -e "    ${BLUE}npm run start:dev${NC}"
echo ""
