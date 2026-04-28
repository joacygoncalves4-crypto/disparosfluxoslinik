#!/bin/bash
# sync-to-vps.sh — roda no seu PC Windows (Git Bash ou WSL)
# Ajuste as variáveis abaixo

VPS_USER="root"
VPS_IP="77.237.234.80"
REMOTE_DIR="/opt/wa-disparo"

LOCAL_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Enviando arquivos para $VPS_USER@$VPS_IP:$REMOTE_DIR ..."

rsync -avz --progress \
  --exclude 'node_modules' \
  --exclude 'backend/data' \
  --exclude 'backend/uploads' \
  --exclude '.git' \
  --exclude 'frontend/dist' \
  "$LOCAL_DIR/" \
  "$VPS_USER@$VPS_IP:$REMOTE_DIR/"

echo ""
echo "Rodando deploy na VPS..."
ssh "$VPS_USER@$VPS_IP" "bash $REMOTE_DIR/deploy.sh"
