/**
 * Dispatcher — worker de disparo com anti-bloqueio completo.
 *
 * Regras implementadas:
 * - Horário comercial (configurável)
 * - Limite diário por instância
 * - Rotação entre instâncias a cada N envios (batch aleatório 5-10)
 * - Intervalo aleatório 40-90s entre mensagens
 * - Pausa longa a cada 20-30 envios (2-5 min)
 * - Presence "composing" antes do send
 * - LOCK transacional por lead (status=sending)
 * - Ordem randomizada da fila
 */

const db = require('../db/database');
const evo = require('../services/evolutionApi');
const { fileToBase64, getMimeType } = require('../services/mediaService');

let timer = null;
let running = false;

// --- helpers ----------------------------------------------------------

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function isBusinessHour(startH, endH) {
  const now = new Date();
  const h = now.getHours();
  return h >= startH && h < endH;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getDailyCount(instanceId) {
  const row = db.prepare(
    'SELECT count FROM daily_counts WHERE instance_id=? AND date=?'
  ).get(instanceId, todayStr());
  return row ? row.count : 0;
}

function incrementDailyCount(instanceId) {
  db.prepare(
    `INSERT INTO daily_counts(instance_id, date, count) VALUES(?,?,1)
     ON CONFLICT(instance_id, date) DO UPDATE SET count=count+1`
  ).run(instanceId, todayStr());
}

// Tenta pegar um lead com LOCK transacional
// Retorna o lead com status marcado como 'sending', ou null
function acquireLead(campaignId, instanceId) {
  let lead = null;
  db.transaction(() => {
    // Seleciona aleatoriamente um pending da campanha
    lead = db.prepare(
      `SELECT * FROM leads
       WHERE campaign_id=? AND status='pending'
       ORDER BY RANDOM() LIMIT 1`
    ).get(campaignId);

    if (!lead) return;

    // Marca atomicamente como sending com a instância escolhida
    const updated = db.prepare(
      `UPDATE leads SET status='sending', instance_id=?, attempts=attempts+1
       WHERE id=? AND status='pending'`
    ).run(instanceId, lead.id);

    if (updated.changes === 0) lead = null; // outro processo pegou antes
  })();
  return lead;
}

// --- lógica de envio --------------------------------------------------

async function sendLeadMessage(campaign, instance, lead) {
  const presenceDuration = rand(2000, 4000);
  await evo.sendPresence(instance, lead.numero);
  await sleep(presenceDuration);

  // Monta a mensagem: substitui {{nome}} se houver
  const text = campaign.initial_message.replace(/\{\{nome\}\}/gi, lead.nome || 'amigo(a)');

  await evo.sendText(instance, lead.numero, text);

  db.prepare(
    `UPDATE leads SET status='sent', sent_at=datetime('now'), instance_id=? WHERE id=?`
  ).run(instance.id, lead.id);

  db.prepare(
    `INSERT INTO message_logs(lead_id, direction, content) VALUES(?,?,?)`
  ).run(lead.id, 'out', text);

  incrementDailyCount(instance.id);
}

// --- loop principal ---------------------------------------------------

async function runOnce() {
  if (running) return;
  running = true;

  try {
    // Busca campanhas ativas
    const campaigns = db.prepare(
      `SELECT * FROM campaigns WHERE status='active'`
    ).all();

    for (const campaign of campaigns) {
      // Verifica horário comercial
      if (!isBusinessHour(campaign.business_start, campaign.business_end)) continue;

      // Verifica se ainda há leads pending
      const pendingCount = db.prepare(
        `SELECT COUNT(*) as n FROM leads WHERE campaign_id=? AND status='pending'`
      ).get(campaign.id);

      if (pendingCount.n === 0) {
        // Verifica se todos foram processados
        const leftCount = db.prepare(
          `SELECT COUNT(*) as n FROM leads WHERE campaign_id=? AND status IN ('pending','sending')`
        ).get(campaign.id);
        if (leftCount.n === 0) {
          db.prepare(`UPDATE campaigns SET status='finished' WHERE id=?`).run(campaign.id);
        }
        continue;
      }

      // Instâncias da campanha
      const instances = db.prepare(
        `SELECT i.* FROM instances i
         JOIN campaign_instances ci ON ci.instance_id=i.id
         WHERE ci.campaign_id=?`
      ).all(campaign.id);

      if (instances.length === 0) continue;

      const batchSize = rand(campaign.batch_size_min, campaign.batch_size_max);
      const pauseEvery = rand(campaign.pause_every_min, campaign.pause_every_max);

      let sent = 0;
      let totalSentThisRun = 0;

      // Rotação de instâncias
      for (const instance of instances) {
        const dailyCount = getDailyCount(instance.id);
        const remaining = campaign.daily_limit - dailyCount;
        if (remaining <= 0) continue;

        const toSend = Math.min(batchSize, remaining);

        for (let i = 0; i < toSend; i++) {
          const lead = acquireLead(campaign.id, instance.id);
          if (!lead) break; // sem mais pending

          try {
            await sendLeadMessage(campaign, instance, lead);
            sent++;
            totalSentThisRun++;
          } catch (err) {
            const errMsg = err?.response?.data
              ? JSON.stringify(err.response.data)
              : err.message;

            db.prepare(
              `UPDATE leads SET status='failed', error_message=? WHERE id=?`
            ).run(errMsg, lead.id);

            db.prepare(
              `INSERT INTO message_logs(lead_id, direction, content) VALUES(?,?,?)`
            ).run(lead.id, 'out', 'ERRO: ' + errMsg);
          }

          // Pausa longa periódica
          if (totalSentThisRun > 0 && totalSentThisRun % pauseEvery === 0) {
            const pauseMs = rand(campaign.pause_duration_min, campaign.pause_duration_max) * 1000;
            console.log(`[Dispatcher] Pausa longa: ${pauseMs / 1000}s após ${totalSentThisRun} envios`);
            await sleep(pauseMs);
          } else if (i < toSend - 1) {
            // Intervalo normal entre mensagens
            const intervalMs = rand(campaign.interval_min, campaign.interval_max) * 1000;
            await sleep(intervalMs);
          }
        }

        // Pequena pausa entre troca de instâncias
        if (instances.indexOf(instance) < instances.length - 1) {
          await sleep(rand(3000, 8000));
        }
      }

      console.log(`[Dispatcher] Campanha "${campaign.name}": ${sent} enviados`);
    }
  } catch (err) {
    console.error('[Dispatcher] Erro no loop:', err.message);
  } finally {
    running = false;
  }
}

function start() {
  if (timer) return; // já rodando
  console.log('[Dispatcher] Iniciado');
  // Roda imediatamente e depois a cada 60s (intervalo base entre ciclos)
  runOnce();
  timer = setInterval(runOnce, 60_000);
}

function stop() {
  if (timer) {
    clearInterval(timer);
    timer = null;
    console.log('[Dispatcher] Parado');
  }
}

module.exports = { start, stop };
