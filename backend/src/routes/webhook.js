/**
 * Webhook Evolution API — recebe messages.upsert
 *
 * CRÍTICO: usa UPDATE ... WHERE status='replied' pra garantir
 * que apenas UMA resposta seja enviada mesmo com 10 webhooks simultâneos.
 */

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const evo = require('../services/evolutionApi');
const { fileToBase64, getMimeType } = require('../services/mediaService');

function normalizeIncoming(number) {
  return String(number).replace(/\D/g, '');
}

async function sendAutoReply(campaign, instance, lead) {
  if (!campaign.reply_type || !campaign.reply_media_path) return;

  try {
    const base64 = fileToBase64(campaign.reply_media_path);
    const mime = getMimeType(campaign.reply_media_path);

    let caption = campaign.reply_caption || '';
    if (campaign.reply_link) caption += (caption ? '\n' : '') + campaign.reply_link;

    await evo.sendMedia(instance, lead.numero, campaign.reply_type, base64, mime, caption || null);

    // Marca reply_sent de forma atômica — garante idempotência
    const updated = db.prepare(
      `UPDATE leads SET status='reply_sent', reply_sent_at=datetime('now')
       WHERE id=? AND status='replied'`
    ).run(lead.id);

    if (updated.changes > 0) {
      db.prepare(
        `INSERT INTO message_logs(lead_id, direction, content) VALUES(?,?,?)`
      ).run(lead.id, 'out', '[REPLY] ' + caption);
    }
  } catch (err) {
    console.error('[Webhook] Erro ao enviar resposta automática:', err.message);
  }
}

// POST /webhook/evolution
router.post('/evolution', async (req, res) => {
  // Responde imediatamente para não travar a Evolution
  res.json({ ok: true });

  try {
    const body = req.body;

    // Suporte a formato envelope da Evolution v2
    const event = body.event || body.type;
    const data = body.data || body;

    if (event && event !== 'messages.upsert') return;

    const messages = Array.isArray(data.messages)
      ? data.messages
      : data.message
      ? [data.message]
      : [data];

    for (const msg of messages) {
      const fromMe = msg.key?.fromMe ?? msg.fromMe ?? false;
      if (fromMe) continue;

      // Extrai número
      const rawNumber =
        msg.key?.remoteJid ||
        msg.remoteJid ||
        msg.from || '';

      const numero = normalizeIncoming(rawNumber.replace('@s.whatsapp.net', ''));
      if (!numero || numero.length < 10) continue;

      // Extrai conteúdo da mensagem (log)
      const content =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        msg.body || '[mídia]';

      // Encontra lead pelo número (pode ter mais de um, pega o mais recente sent/replied)
      const lead = db.prepare(
        `SELECT l.*, c.reply_type, c.reply_media_path, c.reply_caption, c.reply_link
         FROM leads l
         JOIN campaigns c ON c.id=l.campaign_id
         WHERE l.numero LIKE ? AND l.status IN ('sent','replied')
         ORDER BY l.sent_at DESC LIMIT 1`
      ).get('%' + numero.slice(-10));

      if (!lead) continue;

      // Log da mensagem recebida
      db.prepare(
        `INSERT INTO message_logs(lead_id, direction, content) VALUES(?,?,?)`
      ).run(lead.id, 'in', content);

      // Marca como 'replied' ATOMICAMENTE — apenas se ainda estava 'sent'
      const updated = db.prepare(
        `UPDATE leads SET status='replied', replied_at=datetime('now')
         WHERE id=? AND status='sent'`
      ).run(lead.id);

      if (updated.changes === 0) {
        // Já estava em replied ou reply_sent — ignora para não duplicar
        continue;
      }

      // Busca instância que fez o disparo
      const instance = db.prepare('SELECT * FROM instances WHERE id=?').get(lead.instance_id);
      if (!instance) continue;

      // Monta objeto de campanha a partir dos campos joinados
      const campaign = {
        id: lead.campaign_id,
        reply_type: lead.reply_type,
        reply_media_path: lead.reply_media_path,
        reply_caption: lead.reply_caption,
        reply_link: lead.reply_link,
      };

      await sendAutoReply(campaign, instance, lead);
    }
  } catch (err) {
    console.error('[Webhook] Erro:', err.message);
  }
});

module.exports = router;
