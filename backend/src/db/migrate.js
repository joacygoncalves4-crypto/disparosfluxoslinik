require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const db = require('./database');

db.exec(`
  CREATE TABLE IF NOT EXISTS instances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    base_url TEXT NOT NULL,
    api_key TEXT NOT NULL,
    instance_name TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK(status IN ('draft','active','paused','cancelled','finished')),
    reply_type TEXT CHECK(reply_type IN ('image','video','audio')) DEFAULT NULL,
    reply_media_path TEXT DEFAULT NULL,
    reply_caption TEXT DEFAULT NULL,
    reply_link TEXT DEFAULT NULL,
    daily_limit INTEGER DEFAULT 150,
    interval_min INTEGER DEFAULT 40,
    interval_max INTEGER DEFAULT 90,
    batch_size_min INTEGER DEFAULT 5,
    batch_size_max INTEGER DEFAULT 10,
    pause_every_min INTEGER DEFAULT 20,
    pause_every_max INTEGER DEFAULT 30,
    pause_duration_min INTEGER DEFAULT 120,
    pause_duration_max INTEGER DEFAULT 300,
    business_start INTEGER DEFAULT 8,
    business_end INTEGER DEFAULT 20,
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Passos da sequência de disparo (áudio, texto, imagem, vídeo em qualquer ordem)
  CREATE TABLE IF NOT EXISTS campaign_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('text','audio','image','video')),
    content TEXT DEFAULT NULL,
    media_path TEXT DEFAULT NULL,
    caption TEXT DEFAULT NULL,
    delay_seconds INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS campaign_instances (
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    instance_id INTEGER NOT NULL REFERENCES instances(id) ON DELETE CASCADE,
    PRIMARY KEY (campaign_id, instance_id)
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    instance_id INTEGER REFERENCES instances(id),
    numero TEXT NOT NULL,
    nome TEXT DEFAULT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK(status IN ('pending','in_progress','sent','failed','replied','reply_sent')),
    current_step INTEGER DEFAULT 0,
    next_step_at TEXT DEFAULT NULL,
    sent_at TEXT DEFAULT NULL,
    replied_at TEXT DEFAULT NULL,
    reply_sent_at TEXT DEFAULT NULL,
    error_message TEXT DEFAULT NULL,
    attempts INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_leads_campaign_status ON leads(campaign_id, status);
  CREATE INDEX IF NOT EXISTS idx_leads_numero ON leads(numero);
  CREATE INDEX IF NOT EXISTS idx_leads_next_step ON leads(next_step_at, status);

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS message_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
    direction TEXT CHECK(direction IN ('out','in')) NOT NULL,
    content TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS daily_counts (
    instance_id INTEGER NOT NULL REFERENCES instances(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    count INTEGER DEFAULT 0,
    PRIMARY KEY (instance_id, date)
  );
`);

const defaultSettings = [
  ['default_daily_limit', '150'],
  ['interval_min', '40'],
  ['interval_max', '90'],
  ['batch_size_min', '5'],
  ['batch_size_max', '10'],
  ['pause_every_min', '20'],
  ['pause_every_max', '30'],
  ['pause_duration_min', '120'],
  ['pause_duration_max', '300'],
  ['business_start', '8'],
  ['business_end', '20'],
];

const upsertSetting = db.prepare(
  `INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)`
);
for (const [k, v] of defaultSettings) upsertSetting.run(k, v);

console.log('Migration completed successfully.');
process.exit(0);
