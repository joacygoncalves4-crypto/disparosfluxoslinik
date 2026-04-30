const axios = require('axios');

const EVO_URL = process.env.EVOLUTION_URL;
const EVO_KEY = process.env.EVOLUTION_API_KEY;
const INSTANCE = process.env.INSTANCE;
const GROUP_JID = process.env.GROUP_JID;

const WELCOME_TYPE         = process.env.WELCOME_TYPE || 'text';
const WELCOME_TEXT         = process.env.WELCOME_TEXT || 'Seja bem-vindo!';
const WELCOME_MEDIA_URL    = process.env.WELCOME_MEDIA_URL || '';
const WELCOME_DELAY        = Number(process.env.WELCOME_DELAY_SECONDS || 5) * 1000;

const REPLY_TYPE           = process.env.REPLY_TYPE || 'text';
const REPLY_TEXT           = process.env.REPLY_TEXT || 'Obrigado por responder!';
const REPLY_MEDIA_URL      = process.env.REPLY_MEDIA_URL || '';

// Leads que enviamos boas vindas mas ainda não responderam
// (in-memory — suficiente para a maioria dos casos no Vercel)
const pendingLeads = new Set();

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function normalize(jid) {
  return jid.replace(/[@:].*/g, '').replace(/\D/g, '');
}

function personalizar(text, nome) {
  return text.replace(/\{\{nome\}\}/gi, nome || 'amigo(a)');
}

async function sendText(number, text) {
  await axios.post(`${EVO_URL}/message/sendText/${INSTANCE}`, {
    number,
    textMessage: { text },
    options: { delay: 1200 },
  }, { headers: { apikey: EVO_KEY } });
}

async function sendMedia(number, mediatype, mediaUrl, caption) {
  await axios.post(`${EVO_URL}/message/sendMedia/${INSTANCE}`, {
    number,
    mediaMessage: { mediatype, media: mediaUrl, caption: caption || '' },
  }, { headers: { apikey: EVO_KEY } });
}

async function sendPresence(number) {
  await axios.post(`${EVO_URL}/chat/sendPresence/${INSTANCE}`, {
    number,
    options: { presence: 'composing' },
  }, { headers: { apikey: EVO_KEY } }).catch(() => {});
}

async function dispararMensagem(number, type, text, mediaUrl, nome) {
  await sendPresence(number);
  await sleep(2000);
  if (type === 'text') {
    await sendText(number, personalizar(text, nome));
  } else {
    await sendMedia(number, type, mediaUrl, personalizar(text, nome));
  }
}

// ─── Handler principal ────────────────────────────────────────────────────────

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(200).json({ ok: true });

  // Responde imediatamente pra Evolution não dar timeout
  res.status(200).json({ ok: true });

  try {
    const body  = req.body || {};
    const event = body.event || body.type || '';
    const data  = body.data  || body;

    // ── 1. Novo membro no grupo ────────────────────────────────────────────
    if (event === 'group.participants.update' || event === 'GROUP_PARTICIPANTS_UPDATE') {
      const groupJid = data.id || data.groupJid || '';
      if (groupJid !== GROUP_JID) return;

      const participants = data.participants || [];
      const action       = data.action || '';
      if (action !== 'add') return;

      for (const jid of participants) {
        const number = normalize(jid);
        if (!number) continue;

        console.log(`[BotBV] Novo membro: ${number}`);
        pendingLeads.add(number);

        // Delay antes de mandar boas vindas
        await sleep(WELCOME_DELAY);

        // Tenta pegar o nome do perfil via Evolution
        let nome = '';
        try {
          const { data: profile } = await axios.get(
            `${EVO_URL}/chat/fetchProfile/${INSTANCE}?number=${number}`,
            { headers: { apikey: EVO_KEY } }
          );
          nome = profile?.name || profile?.pushName || '';
        } catch {}

        await dispararMensagem(number, WELCOME_TYPE, WELCOME_TEXT, WELCOME_MEDIA_URL, nome);
        console.log(`[BotBV] Boas vindas enviadas → ${number}`);
      }
      return;
    }

    // ── 2. Lead respondeu (mensagem privada) ──────────────────────────────
    if (event === 'messages.upsert' || event === 'MESSAGES_UPSERT') {
      const messages = Array.isArray(data.messages)
        ? data.messages
        : data.message ? [data.message] : [data];

      for (const msg of messages) {
        const fromMe = msg.key?.fromMe ?? msg.fromMe ?? false;
        if (fromMe) continue;

        const remoteJid = msg.key?.remoteJid || msg.remoteJid || '';

        // Ignora mensagens de grupo
        if (remoteJid.endsWith('@g.us')) continue;

        const number = normalize(remoteJid);
        if (!number) continue;

        // Só responde se enviamos boas vindas pra esse lead
        if (!pendingLeads.has(number)) continue;
        pendingLeads.delete(number); // Remove pra não responder duas vezes

        console.log(`[BotBV] Lead respondeu: ${number} → enviando follow-up`);
        await dispararMensagem(number, REPLY_TYPE, REPLY_TEXT, REPLY_MEDIA_URL, '');
      }
      return;
    }

  } catch (err) {
    console.error('[BotBV] Erro:', err.message);
  }
};
