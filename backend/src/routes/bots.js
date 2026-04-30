const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const axios   = require('axios');
const db      = require('../db/database');

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

const EVO_URL = process.env.EVOLUTION_URL;
const EVO_KEY = process.env.EVOLUTION_API_KEY;

function evoClient(instanceName) {
  return axios.create({
    baseURL: EVO_URL,
    headers: { apikey: EVO_KEY },
    timeout: 15000,
  });
}

// Configura webhook na Evolution para essa instância
async function setupWebhook(instanceName) {
  const webhookUrl = process.env.WEBHOOK_PUBLIC_URL || `http://${process.env.VPS_IP || '77.237.234.80'}:3001/webhook/bot`;
  await evoClient().post(`/webhook/set/${instanceName}`, {
    webhook: {
      enabled: true,
      url: webhookUrl,
      events: ['GROUP_PARTICIPANTS_UPDATE', 'MESSAGES_UPSERT'],
    }
  }).catch(e => console.error('Webhook setup error:', e.message));
}

// GET /bots
router.get('/', (req, res) => {
  const bots = db.prepare('SELECT * FROM bots ORDER BY created_at DESC').all();
  res.json(bots.map(b => ({
    ...b,
    stats: {
      welcomed: db.prepare("SELECT COUNT(*) as n FROM bot_leads WHERE bot_id=?").get(b.id)?.n || 0,
      replied:  db.prepare("SELECT COUNT(*) as n FROM bot_leads WHERE bot_id=? AND status='replied'").get(b.id)?.n || 0,
    }
  })));
});

// GET /bots/:id
router.get('/:id', (req, res) => {
  const bot = db.prepare('SELECT * FROM bots WHERE id=?').get(req.params.id);
  if (!bot) return res.status(404).json({ error: 'Bot não encontrado' });
  const leads = db.prepare('SELECT * FROM bot_leads WHERE bot_id=? ORDER BY id DESC LIMIT 200').all(req.params.id);
  const stats = {
    welcomed: db.prepare("SELECT COUNT(*) as n FROM bot_leads WHERE bot_id=?").get(req.params.id)?.n || 0,
    replied:  db.prepare("SELECT COUNT(*) as n FROM bot_leads WHERE bot_id=? AND status='replied'").get(req.params.id)?.n || 0,
    failed:   db.prepare("SELECT COUNT(*) as n FROM bot_leads WHERE bot_id=? AND status='failed'").get(req.params.id)?.n || 0,
  };
  res.json({ ...bot, leads, stats });
});

// POST /bots — cria bot e ativa webhook
router.post('/', upload.single('resposta_media'), async (req, res) => {
  const { name, instance_name, group_jid, group_name, disparo_text, resposta_text } = req.body;
  if (!name || !instance_name || !group_jid || !disparo_text)
    return res.status(400).json({ error: 'Campos obrigatórios faltando' });

  const r = db.prepare(`
    INSERT INTO bots (name, instance_name, group_jid, group_name, disparo_text, resposta_media_path, resposta_text)
    VALUES (?,?,?,?,?,?,?)
  `).run(name, instance_name, group_jid, group_name || '', disparo_text, req.file?.path || null, resposta_text || '');

  await setupWebhook(instance_name);
  res.status(201).json({ id: r.lastInsertRowid });
});

// PUT /bots/:id — atualiza (com opcional novo upload de imagem)
router.put('/:id', upload.single('resposta_media'), async (req, res) => {
  const bot = db.prepare('SELECT * FROM bots WHERE id=?').get(req.params.id);
  if (!bot) return res.status(404).json({ error: 'Bot não encontrado' });

  const { name, instance_name, group_jid, group_name, disparo_text, resposta_text } = req.body;
  let mediaPath = bot.resposta_media_path;

  if (req.file) {
    if (mediaPath && fs.existsSync(mediaPath)) fs.unlinkSync(mediaPath);
    mediaPath = req.file.path;
  }

  db.prepare(`
    UPDATE bots SET name=?, instance_name=?, group_jid=?, group_name=?,
    disparo_text=?, resposta_media_path=?, resposta_text=? WHERE id=?
  `).run(name, instance_name, group_jid, group_name || '', disparo_text, mediaPath, resposta_text || '', req.params.id);

  if (instance_name !== bot.instance_name) await setupWebhook(instance_name);
  res.json({ ok: true });
});

// PATCH /bots/:id/status
router.patch('/:id/status', (req, res) => {
  db.prepare('UPDATE bots SET status=? WHERE id=?').run(req.body.status, req.params.id);
  res.json({ ok: true });
});

// DELETE /bots/:id
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM bots WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

// GET /bots/:id/leads
router.get('/:id/leads', (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const offset = (Number(page) - 1) * Number(limit);
  const leads = db.prepare('SELECT * FROM bot_leads WHERE bot_id=? ORDER BY id DESC LIMIT ? OFFSET ?')
    .all(req.params.id, Number(limit), offset);
  const total = db.prepare('SELECT COUNT(*) as n FROM bot_leads WHERE bot_id=?').get(req.params.id)?.n || 0;
  res.json({ leads, total, page: Number(page) });
});

module.exports = router;
