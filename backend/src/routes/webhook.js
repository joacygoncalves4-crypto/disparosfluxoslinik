const express = require('express');
const router  = express.Router();
const axios   = require('axios');
const fs      = require('fs');
const db      = require('../db/database');

const EVO_URL = process.env.EVOLUTION_URL;
const EVO_KEY = process.env.EVOLUTION_API_KEY;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function normalize(jid) {
  return String(jid || '').replace(/@.*/g, '').replace(/\D/g, '');
}

async function sendText(instance, number, text) {
  await axios.post(`${EVO_URL}/message/sendText/${instance}`, {
    number,
    textMessage: { text },
    options: { delay: 1500 },
  }, { headers: { apikey: EVO_KEY } });
}

async function sendMedia(instance, number, imagePath, caption) {
  const base64 = fs.readFileSync(imagePath).toString('base64');
  const ext    = imagePath.split('.').pop().toLowerCase();
  const mime   = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' }[ext] || 'image/jpeg';
  await axios.post(`${EVO_URL}/message/sendMedia/${instance}`, {
    number,
    mediaMessage: { mediatype: 'image', media: base64, mimetype: mime, caption: caption || '' },
  }, { headers: { apikey: EVO_KEY } });
}

// POST /webhook/bot — recebe eventos da Evolution
router.post('/bot', async (req, res) => {
  res.json({ ok: true }); // responde imediatamente

  try {
    const body  = req.body || {};
    const event = (body.event || body.type || '').toUpperCase();
    const data  = body.data || body;

    // ── 1. Alguém entrou no grupo ─────────────────────────────────────────
    if (event === 'GROUP_PARTICIPANTS_UPDATE') {
      if ((data.action || '') !== 'add') return;
      const groupJid     = data.id || data.groupJid || '';
      const participants = data.participants || [];

      // Acha bots ativos para esse grupo (qualquer instância)
      const bots = db.prepare(
        "SELECT * FROM bots WHERE status='active' AND group_jid=?"
      ).all(groupJid);
      if (!bots.length) return;

      for (const bot of bots) {
        for (const jid of participants) {
          const numero = normalize(jid);
          if (!numero || numero.length < 10) continue;

          // Insere lead (ignora se já existe)
          try {
            db.prepare(
              'INSERT OR IGNORE INTO bot_leads (bot_id, numero, status) VALUES (?,?,?)'
            ).run(bot.id, numero, 'welcomed');
          } catch {}

          // Pequeno delay anti-bloqueio
          await sleep(3000 + Math.random() * 4000);

          // Envia disparo (texto de atenção)
          try {
            await sendText(bot.instance_name, numero, bot.disparo_text);
            console.log(`[Bot #${bot.id}] Disparo → ${numero}`);
          } catch (e) {
            console.error(`[Bot #${bot.id}] Erro disparo ${numero}:`, e.message);
            db.prepare("UPDATE bot_leads SET status='failed' WHERE bot_id=? AND numero=?").run(bot.id, numero);
          }
        }
      }
      return;
    }

    // ── 2. Lead respondeu (mensagem privada) ─────────────────────────────
    if (event === 'MESSAGES_UPSERT') {
      const messages = Array.isArray(data.messages)
        ? data.messages
        : data.message ? [data.message] : [data];

      for (const msg of messages) {
        const fromMe    = msg.key?.fromMe ?? msg.fromMe ?? false;
        if (fromMe) continue;

        const remoteJid = msg.key?.remoteJid || msg.remoteJid || '';
        if (remoteJid.endsWith('@g.us')) continue; // ignora msg de grupo

        const numero = normalize(remoteJid);
        if (!numero || numero.length < 10) continue;

        // ─ LOCK ATÔMICO: só responde se status='welcomed', muda pra 'replied' em 1 query ─
        // Isso garante que mesmo 10 webhooks simultâneos só disparam 1 resposta
        const lead = db.prepare(
          "SELECT bl.*, b.instance_name, b.resposta_media_path, b.resposta_text FROM bot_leads bl JOIN bots b ON b.id=bl.bot_id WHERE bl.numero=? AND bl.status='welcomed' AND b.status='active' LIMIT 1"
        ).get(numero);

        if (!lead) continue; // já respondeu ou não é lead

        // Marca como replied ANTES de enviar (previne duplicatas)
        const updated = db.prepare(
          "UPDATE bot_leads SET status='replied', replied_at=datetime('now') WHERE id=? AND status='welcomed'"
        ).run(lead.id);

        if (updated.changes === 0) continue; // outro webhook já processou

        console.log(`[Bot #${lead.bot_id}] Resposta de ${numero} → enviando mensagem principal`);

        await sleep(2000 + Math.random() * 3000);

        try {
          if (lead.resposta_media_path && fs.existsSync(lead.resposta_media_path)) {
            await sendMedia(lead.instance_name, numero, lead.resposta_media_path, lead.resposta_text || '');
          } else if (lead.resposta_text) {
            await sendText(lead.instance_name, numero, lead.resposta_text);
          }
          console.log(`[Bot #${lead.bot_id}] Resposta enviada → ${numero}`);
        } catch (e) {
          console.error(`[Bot #${lead.bot_id}] Erro ao enviar resposta:`, e.message);
        }
      }
      return;
    }

  } catch (err) {
    console.error('[Webhook] Erro:', err.message);
  }
});

// Mantém compatibilidade com webhook anterior de campanhas
router.post('/evolution', async (req, res) => {
  res.json({ ok: true });
});

module.exports = router;
