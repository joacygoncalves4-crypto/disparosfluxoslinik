const express = require('express');
const router = express.Router();
const db = require('../db/database');

// GET /settings
router.get('/', (req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  res.json(obj);
});

// PUT /settings — atualiza vários de uma vez
router.put('/', (req, res) => {
  const upsert = db.prepare(
    `INSERT INTO settings(key, value) VALUES(?, ?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value`
  );
  const updateAll = db.transaction((pairs) => {
    for (const [k, v] of pairs) upsert.run(k, String(v));
  });
  updateAll(Object.entries(req.body));
  res.json({ ok: true });
});

module.exports = router;
