const express  = require('express');
const router   = express.Router();
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const db       = require('../db/database');
const { parseCsv } = require('../services/csvParser');
const dispatcher   = require('../worker/dispatcher');

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname));
  },
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

// ─── helpers ──────────────────────────────────────────────────────────────────

function getSteps(campaignId) {
  return db.prepare(
    `SELECT * FROM campaign_steps WHERE campaign_id=? ORDER BY step_order ASC`
  ).all(campaignId);
}

// ─── GET /campaigns ───────────────────────────────────────────────────────────

router.get('/', (req, res) => {
  const campaigns = db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC').all();
  const counts = db.prepare(
    `SELECT campaign_id,
       SUM(CASE WHEN status='sent'       THEN 1 ELSE 0 END) as sent,
       SUM(CASE WHEN status='failed'     THEN 1 ELSE 0 END) as failed,
       SUM(CASE WHEN status='replied'    THEN 1 ELSE 0 END) as replied,
       SUM(CASE WHEN status='reply_sent' THEN 1 ELSE 0 END) as reply_sent,
       SUM(CASE WHEN status='in_progress'THEN 1 ELSE 0 END) as in_progress,
       COUNT(*) as total
     FROM leads GROUP BY campaign_id`
  ).all();

  const countMap = {};
  for (const c of counts) countMap[c.campaign_id] = c;

  res.json(campaigns.map(c => ({
    ...c,
    steps: getSteps(c.id),
    stats: countMap[c.id] || { sent:0, failed:0, replied:0, reply_sent:0, in_progress:0, total:0 }
  })));
});

// ─── GET /campaigns/:id ───────────────────────────────────────────────────────

router.get('/:id', (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id=?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campanha não encontrada' });

  const instances = db.prepare(
    `SELECT i.* FROM instances i
     JOIN campaign_instances ci ON ci.instance_id=i.id WHERE ci.campaign_id=?`
  ).all(req.params.id);

  const stats = db.prepare(
    `SELECT
       SUM(CASE WHEN status='pending'    THEN 1 ELSE 0 END) as pending,
       SUM(CASE WHEN status='in_progress'THEN 1 ELSE 0 END) as in_progress,
       SUM(CASE WHEN status='sent'       THEN 1 ELSE 0 END) as sent,
       SUM(CASE WHEN status='failed'     THEN 1 ELSE 0 END) as failed,
       SUM(CASE WHEN status='replied'    THEN 1 ELSE 0 END) as replied,
       SUM(CASE WHEN status='reply_sent' THEN 1 ELSE 0 END) as reply_sent,
       COUNT(*) as total
     FROM leads WHERE campaign_id=?`
  ).get(req.params.id);

  res.json({ ...campaign, instances, steps: getSteps(req.params.id), stats });
});

// ─── GET /campaigns/:id/leads ─────────────────────────────────────────────────

router.get('/:id/leads', (req, res) => {
  const { page = 1, limit = 50, status } = req.query;
  const offset = (Number(page) - 1) * Number(limit);
  let where = 'campaign_id = ?';
  const params = [req.params.id];
  if (status) { where += ' AND status = ?'; params.push(status); }

  const leads = db.prepare(
    `SELECT * FROM leads WHERE ${where} ORDER BY id LIMIT ? OFFSET ?`
  ).all(...params, Number(limit), offset);
  const total = db.prepare(`SELECT COUNT(*) as n FROM leads WHERE ${where}`).get(...params);

  res.json({ leads, total: total.n, page: Number(page), limit: Number(limit) });
});

// ─── POST /campaigns ──────────────────────────────────────────────────────────

router.post('/', (req, res) => {
  const {
    name, instance_ids = [],
    daily_limit=150, interval_min=40, interval_max=90,
    batch_size_min=5, batch_size_max=10,
    pause_every_min=20, pause_every_max=30,
    pause_duration_min=120, pause_duration_max=300,
    business_start=8, business_end=20,
  } = req.body;

  if (!name) return res.status(400).json({ error: 'name é obrigatório' });

  const result = db.prepare(
    `INSERT INTO campaigns
      (name, daily_limit, interval_min, interval_max,
       batch_size_min, batch_size_max, pause_every_min, pause_every_max,
       pause_duration_min, pause_duration_max, business_start, business_end)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    name, daily_limit, interval_min, interval_max,
    batch_size_min, batch_size_max, pause_every_min, pause_every_max,
    pause_duration_min, pause_duration_max, business_start, business_end
  );

  const campaignId = result.lastInsertRowid;
  const insCI = db.prepare('INSERT OR IGNORE INTO campaign_instances(campaign_id,instance_id) VALUES(?,?)');
  for (const iid of instance_ids) insCI.run(campaignId, iid);

  res.status(201).json({ id: campaignId });
});

// ─── PUT /campaigns/:id ───────────────────────────────────────────────────────

router.put('/:id', (req, res) => {
  if (!db.prepare('SELECT id FROM campaigns WHERE id=?').get(req.params.id))
    return res.status(404).json({ error: 'Campanha não encontrada' });

  const {
    name, instance_ids,
    daily_limit, interval_min, interval_max,
    batch_size_min, batch_size_max,
    pause_every_min, pause_every_max,
    pause_duration_min, pause_duration_max,
    business_start, business_end,
  } = req.body;

  db.prepare(
    `UPDATE campaigns SET name=?, daily_limit=?, interval_min=?, interval_max=?,
     batch_size_min=?, batch_size_max=?, pause_every_min=?, pause_every_max=?,
     pause_duration_min=?, pause_duration_max=?, business_start=?, business_end=?
     WHERE id=?`
  ).run(
    name, daily_limit, interval_min, interval_max,
    batch_size_min, batch_size_max, pause_every_min, pause_every_max,
    pause_duration_min, pause_duration_max, business_start, business_end,
    req.params.id
  );

  if (Array.isArray(instance_ids)) {
    db.prepare('DELETE FROM campaign_instances WHERE campaign_id=?').run(req.params.id);
    const ins = db.prepare('INSERT OR IGNORE INTO campaign_instances(campaign_id,instance_id) VALUES(?,?)');
    for (const iid of instance_ids) ins.run(req.params.id, iid);
  }

  res.json({ ok: true });
});

// ─── POST /campaigns/:id/steps ────────────────────────────────────────────────
// Salva a sequência inteira de passos (substitui anterior)

router.post('/:id/steps', upload.array('media', 20), (req, res) => {
  const campaign = db.prepare('SELECT id FROM campaigns WHERE id=?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campanha não encontrada' });

  // steps vem como JSON string no campo "steps"
  let steps;
  try {
    steps = JSON.parse(req.body.steps || '[]');
  } catch {
    return res.status(400).json({ error: 'steps deve ser JSON válido' });
  }

  // Mapeia arquivos enviados por index
  const fileMap = {};
  for (const f of (req.files || [])) {
    const idx = f.fieldname.replace('media_', '');
    fileMap[idx] = f.path;
  }

  // Remove steps antigos
  db.prepare('DELETE FROM campaign_steps WHERE campaign_id=?').run(req.params.id);

  const insert = db.prepare(
    `INSERT INTO campaign_steps(campaign_id,step_order,type,content,media_path,caption,delay_seconds)
     VALUES(?,?,?,?,?,?,?)`
  );

  const insertAll = db.transaction((items) => {
    items.forEach((s, idx) => {
      insert.run(
        req.params.id,
        idx + 1,
        s.type,
        s.content || null,
        fileMap[String(idx)] || s.media_path || null,
        s.caption || null,
        Number(s.delay_seconds) || 0
      );
    });
  });
  insertAll(steps);

  res.json({ ok: true, steps: getSteps(req.params.id) });
});

// ─── POST /campaigns/:id/upload-csv ──────────────────────────────────────────

router.post('/:id/upload-csv', upload.single('csv'), (req, res) => {
  if (!db.prepare('SELECT id FROM campaigns WHERE id=?').get(req.params.id))
    return res.status(404).json({ error: 'Campanha não encontrada' });
  if (!req.file) return res.status(400).json({ error: 'Arquivo CSV não enviado' });

  let leads;
  try {
    leads = parseCsv(req.file.path);
  } catch (e) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Erro ao parsear CSV: ' + e.message });
  }

  if (leads.length === 0) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'Nenhum número válido encontrado no CSV' });
  }

  const ins = db.prepare('INSERT INTO leads(campaign_id,numero,nome) VALUES(?,?,?)');
  db.transaction(ls => { for (const l of ls) ins.run(req.params.id, l.numero, l.nome); })(leads);
  fs.unlinkSync(req.file.path);

  res.json({ inserted: leads.length });
});

// ─── POST /campaigns/:id/upload-media (resposta automática) ──────────────────

router.post('/:id/upload-media', upload.single('media'), (req, res) => {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id=?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campanha não encontrada' });
  if (!req.file) return res.status(400).json({ error: 'Arquivo não enviado' });

  if (campaign.reply_media_path && fs.existsSync(campaign.reply_media_path))
    fs.unlinkSync(campaign.reply_media_path);

  db.prepare(
    `UPDATE campaigns SET reply_type=?, reply_media_path=?, reply_caption=?, reply_link=? WHERE id=?`
  ).run(req.body.reply_type||null, req.file.path, req.body.reply_caption||null, req.body.reply_link||null, req.params.id);

  res.json({ ok: true });
});

// ─── PATCH /campaigns/:id/status ─────────────────────────────────────────────

router.patch('/:id/status', (req, res) => {
  const { action } = req.body;
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id=?').get(req.params.id);
  if (!campaign) return res.status(404).json({ error: 'Campanha não encontrada' });

  const transitions = {
    start:  { from: ['draft','paused'], to: 'active'   },
    pause:  { from: ['active'],         to: 'paused'   },
    resume: { from: ['paused'],         to: 'active'   },
    cancel: { from: ['draft','active','paused'], to: 'cancelled' },
  };

  const t = transitions[action];
  if (!t) return res.status(400).json({ error: 'Ação inválida' });
  if (!t.from.includes(campaign.status))
    return res.status(400).json({ error: `Não é possível ${action} campanha "${campaign.status}"` });

  db.prepare('UPDATE campaigns SET status=? WHERE id=?').run(t.to, req.params.id);
  if (t.to === 'active') dispatcher.start();

  res.json({ ok: true, status: t.to });
});

// ─── DELETE /campaigns/:id ────────────────────────────────────────────────────

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM campaigns WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
