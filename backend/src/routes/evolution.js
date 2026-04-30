// Proxy para Evolution API — usado pelo frontend pra puxar instâncias e grupos
const express = require('express');
const router  = express.Router();
const axios   = require('axios');

const EVO_URL = process.env.EVOLUTION_URL;
const EVO_KEY = process.env.EVOLUTION_API_KEY;

const evo = axios.create({ baseURL: EVO_URL, headers: { apikey: EVO_KEY }, timeout: 15000 });

// GET /evolution/instances — lista todas as instâncias
router.get('/instances', async (req, res) => {
  const { data } = await evo.get('/instance/fetchInstances');
  res.json(data.map(i => ({
    name:   i.name,
    status: i.connectionStatus,
    phone:  (i.ownerJid || '').split('@')[0],
    profileName: i.profileName || '',
  })));
});

// GET /evolution/groups/:instance — lista grupos de uma instância
router.get('/groups/:instance', async (req, res) => {
  const { data } = await evo.get(`/group/fetchAllGroups/${req.params.instance}?getParticipants=false`);
  const groups = Array.isArray(data) ? data : [];
  res.json(groups.map(g => ({
    jid:  g.id,
    name: g.subject || g.name || g.id,
    size: g.size || 0,
  })));
});

// GET /evolution/status/:instance — estado de conexão
router.get('/status/:instance', async (req, res) => {
  const { data } = await evo.get(`/instance/connectionState/${req.params.instance}`);
  res.json(data);
});

// POST /evolution/import — importa instâncias selecionadas para o banco local
router.post('/import', async (req, res) => {
  const db = require('../db/database');
  const { names } = req.body;
  if (!Array.isArray(names) || names.length === 0)
    return res.status(400).json({ error: 'Nenhuma instância selecionada' });

  let imported = 0;
  for (const name of names) {
    const existing = db.prepare('SELECT id FROM instances WHERE instance_name=?').get(name);
    if (existing) continue;
    db.prepare('INSERT INTO instances (name, base_url, api_key, instance_name) VALUES (?,?,?,?)')
      .run(name, EVO_URL, EVO_KEY, name);
    imported++;
  }
  res.json({ imported });
});

module.exports = router;
