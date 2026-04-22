const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { getConnectionState } = require('../services/evolutionApi');

// GET /instances
router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM instances ORDER BY created_at DESC').all();
  res.json(rows);
});

// GET /instances/:id
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM instances WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Instância não encontrada' });
  res.json(row);
});

// POST /instances
router.post('/', (req, res) => {
  const { name, base_url, api_key, instance_name } = req.body;
  if (!name || !base_url || !api_key || !instance_name) {
    return res.status(400).json({ error: 'Campos obrigatórios: name, base_url, api_key, instance_name' });
  }
  const result = db.prepare(
    'INSERT INTO instances (name, base_url, api_key, instance_name) VALUES (?, ?, ?, ?)'
  ).run(name, base_url.replace(/\/$/, ''), api_key, instance_name);

  res.status(201).json({ id: result.lastInsertRowid });
});

// PUT /instances/:id
router.put('/:id', (req, res) => {
  const { name, base_url, api_key, instance_name } = req.body;
  const existing = db.prepare('SELECT id FROM instances WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Instância não encontrada' });

  db.prepare(
    `UPDATE instances SET name=?, base_url=?, api_key=?, instance_name=? WHERE id=?`
  ).run(name, base_url.replace(/\/$/, ''), api_key, instance_name, req.params.id);

  res.json({ ok: true });
});

// DELETE /instances/:id
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM instances WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// GET /instances/:id/test — testa conexão
router.get('/:id/test', async (req, res) => {
  const instance = db.prepare('SELECT * FROM instances WHERE id = ?').get(req.params.id);
  if (!instance) return res.status(404).json({ error: 'Instância não encontrada' });

  try {
    const state = await getConnectionState(instance);
    res.json({ ok: true, state });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

module.exports = router;
