require('dotenv').config();
require('express-async-errors');

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Servir arquivos de upload (debug — em prod use nginx)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Rotas
app.use('/api/instances', require('./routes/instances'));
app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/bots', require('./routes/bots'));
app.use('/api/evolution', require('./routes/evolution'));
app.use('/webhook', require('./routes/webhook'));

// Health check
app.get('/health', (req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// Error handler
app.use(require('./middleware/errorHandler'));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`[Server] Backend rodando em http://localhost:${PORT}`);

  // Inicia dispatcher automaticamente se houver campanhas ativas
  const db = require('./db/database');
  const active = db.prepare(`SELECT COUNT(*) as n FROM campaigns WHERE status='active'`).get();
  if (active.n > 0) {
    const dispatcher = require('./worker/dispatcher');
    dispatcher.start();
  }
});

module.exports = app;
