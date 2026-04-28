#!/bin/bash
# deploy.sh — roda na VPS via SSH
# Uso: bash deploy.sh

set -e

echo "=== Deploy WA Disparo ==="

# 1. Node.js 20
if ! command -v node &>/dev/null || [[ $(node -v | cut -d. -f1 | tr -d v) -lt 20 ]]; then
  echo "Instalando Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

# 2. PM2
if ! command -v pm2 &>/dev/null; then
  npm install -g pm2
fi

# 3. Pasta do projeto
APP_DIR="/opt/wa-disparo"
mkdir -p "$APP_DIR"
cd "$APP_DIR"

# 4. Copia arquivos (rode isso do seu PC via rsync antes deste script)
# rsync -avz --exclude node_modules --exclude data --exclude .git \
#   "/caminho/local/" "usuario@IP_VPS:/opt/wa-disparo/"

# 5. Instala dependências
cd "$APP_DIR/backend"
npm install --omit=dev

# 6. Cria .env se não existir
if [ ! -f .env ]; then
  cp .env.example .env
  echo "⚠️  Edite /opt/wa-disparo/backend/.env antes de continuar!"
  echo "   nano /opt/wa-disparo/backend/.env"
  exit 1
fi

# 7. Migration
node src/db/migrate.js

# 8. PM2
pm2 delete wa-disparo 2>/dev/null || true
pm2 start src/app.js --name wa-disparo
pm2 save
pm2 startup | tail -1 | bash 2>/dev/null || true

echo ""
echo "=== Backend rodando! ==="
pm2 status
