# WA Disparo — Plataforma de Disparo WhatsApp via Evolution API

Plataforma completa de disparos em massa com rotação de instâncias, anti-bloqueio e resposta automática com mídia.

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Backend | Node.js 20 + Express + better-sqlite3 |
| Frontend | React 18 + Vite + TailwindCSS |
| Banco | SQLite (WAL mode) |
| WhatsApp | Evolution API v2 |

---

## Setup rápido (desenvolvimento)

### Pré-requisitos
- Node.js 20+
- Evolution API rodando e acessível

### 1. Clone / extraia o projeto
```bash
cd wa-disparo
```

### 2. Instale dependências
```bash
npm run install:all
```

### 3. Configure o backend
```bash
cp backend/.env.example backend/.env
# edite backend/.env com seus valores
```

### 4. Rode a migration
```bash
npm run migrate
# opcional: dados de exemplo
npm run seed
```

### 5. Suba o projeto
```bash
npm run dev
```

- Frontend: http://localhost:5173  
- Backend API: http://localhost:3001  

---

## Setup produção (VPS Linux)

### Com Docker Compose
```bash
# Configure o .env antes
cp backend/.env.example backend/.env
nano backend/.env

docker compose up -d --build
```

### Sem Docker
```bash
# Instalar dependências
npm run install:all

# Migration
npm run migrate

# Build frontend
cd frontend && npm run build && cd ..

# Servir com PM2
npm install -g pm2
pm2 start backend/src/app.js --name wa-disparo
pm2 save && pm2 startup

# Servir o frontend com nginx — aponte /usr/share/nginx/html para frontend/dist
# e configure o reverse proxy para /api -> localhost:3001
```

---

## Variáveis de ambiente (`backend/.env`)

| Variável | Descrição | Padrão |
|----------|-----------|--------|
| `PORT` | Porta do backend | `3001` |
| `DB_PATH` | Caminho do SQLite | `./data/database.sqlite` |
| `FRONTEND_URL` | URL do frontend (CORS) | `http://localhost:5173` |

---

## Configurar Webhook na Evolution API

No painel da Evolution API (ou via API), configure o webhook da sua instance:

```json
{
  "url": "http://SEU_SERVIDOR:3001/webhook/evolution",
  "webhook_by_events": false,
  "webhook_base64": false,
  "events": ["messages.upsert"]
}
```

Ou via curl:
```bash
curl -X POST "http://SUA_EVOLUTION:8080/webhook/set/NOME_DA_INSTANCE" \
  -H "apikey: SUA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "http://SEU_SERVIDOR:3001/webhook/evolution",
    "events": ["messages.upsert"]
  }'
```

---

## Estrutura de pastas

```
.
├── backend/
│   ├── src/
│   │   ├── db/          # SQLite, migrations, seeds
│   │   ├── routes/      # instances, campaigns, settings, webhook
│   │   ├── services/    # evolutionApi, mediaService, csvParser
│   │   ├── worker/      # dispatcher (anti-bloqueio)
│   │   └── app.js
│   ├── data/            # banco SQLite (gitignored)
│   └── uploads/         # mídias de resposta (gitignored)
├── frontend/
│   └── src/
│       ├── pages/       # Instances, Campaigns, CampaignDetail, Settings
│       ├── components/  # Layout, Sidebar, StatusBadge
│       └── api/         # axios client
├── docker-compose.yml
└── README.md
```

---

## Regras anti-bloqueio implementadas

| Regra | Valor padrão | Configurável |
|-------|-------------|-------------|
| Intervalo entre mensagens | 40–90 segundos | Sim (por campanha) |
| Rotação de instâncias | a cada 5–10 envios | Sim |
| Presence "composing" | 2–4 segundos | Não |
| Pausa longa | a cada 20–30 envios, dura 2–5 min | Sim |
| Limite diário por instância | 150 msgs | Sim |
| Horário comercial | 08:00–20:00 | Sim |
| Ordem da fila | randomizada | Não |
| LOCK de lead | transação SQL | Não |

---

## Formato do CSV

```csv
numero,nome
11999999999,João Silva
21988888888,Maria
5511977777777,Pedro
```

- Coluna `numero` obrigatória (aceita: `numero`, `phone`, `telefone`, `celular`)
- Coluna `nome` opcional
- Números sem DDI recebem `55` automaticamente
- Números com 10 ou 11 dígitos recebem `55` como prefixo

---

## API Endpoints

### Instâncias
- `GET /api/instances` — listar
- `POST /api/instances` — criar
- `PUT /api/instances/:id` — editar
- `DELETE /api/instances/:id` — deletar
- `GET /api/instances/:id/test` — testar conexão

### Campanhas
- `GET /api/campaigns` — listar com stats
- `POST /api/campaigns` — criar
- `GET /api/campaigns/:id` — detalhe com instâncias e stats
- `GET /api/campaigns/:id/leads` — leads paginados
- `PUT /api/campaigns/:id` — editar
- `POST /api/campaigns/:id/upload-csv` — importar leads
- `POST /api/campaigns/:id/upload-media` — upload mídia de resposta
- `PATCH /api/campaigns/:id/status` — `{action: "start"|"pause"|"resume"|"cancel"}`
- `DELETE /api/campaigns/:id` — deletar

### Configurações
- `GET /api/settings` — ler todas
- `PUT /api/settings` — salvar todas

### Webhook
- `POST /webhook/evolution` — endpoint para a Evolution API

---

## Segurança em produção

- Configure um firewall (ufw) expondo apenas 80/443 e fechando 3001
- Use HTTPS com Let's Encrypt (certbot + nginx)
- Troque `FRONTEND_URL` no `.env` para o domínio real
- Considere adicionar autenticação básica no frontend
