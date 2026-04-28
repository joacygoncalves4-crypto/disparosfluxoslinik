/**
 * Dispatcher com suporte a SEQUÊNCIA DE PASSOS.
 *
 * Fluxo por lead:
 *  1. Pega lead pending → marca in_progress + atribui instância
 *  2. Envia passo 1 (ex: áudio)
 *  3. Agenda passo 2 daqui X segundos (ex: 60s)
 *  4. No próximo tick, pega leads in_progress com next_step_at <= agora
 *  5. Envia passo 2 (ex: texto)
 *  6. Repete até acabar os passos → marca sent
 */

const db    = require('../db/database');
const evo   = require('../services/evolutionApi');
const media = require('../services/mediaService');

let timer   = null;
let running = false;

// ─── helpers ──────────────────────────────────────────────────────────────────

function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function sleep(ms)      { return new Promise(r => setTimeout(r, ms)); }

function isBusinessHour(startH, endH) {
  const h = new Date().getHours();
  return h >= startH && h < endH;
}

function todayStr() { return new Date().toISOString().slice(0, 10); }

function getDailyCount(instanceId) {
  const row = db.prepare(
    'SELECT count FROM daily_counts WHERE instance_id=? AND date=?'
  ).get(instanceId, todayStr());
  return row ? row.count : 0;
}

function incrementDailyCount(instanceId) {
  db.prepare(
    `INSERT INTO daily_counts(instance_id,date,count) VALUES(?,?,1)
     ON CONFLICT(instance_id,date) DO UPDATE SET count=count+1`
  ).run(instanceId, todayStr());
}

function nextStepAt(delaySeconds) {
  return new Date(Date.now() + delaySeconds * 1000).toISOString();
}

// ─── enviar um passo individual ───────────────────────────────────────────────

async function sendStep(instance, lead, step) {
  const name = lead.nome || 'amigo(a)';

  // Presence (simular digitação/gravação)
  await evo.sendPresence(instance, lead.numero);
  await sleep(rand(2000, 4000));

  if (step.type === 'text') {
    const text = (step.content || '').replace(/\{\{nome\}\}/gi, name);
    await evo.sendText(instance, lead.numero, text);
    db.prepare(`INSERT INTO message_logs(lead_id,direction,content) VALUES(?,?,?)`)
      .run(lead.id, 'out', text);
  } else {
    // áudio, imagem ou vídeo
    const b64  = media.fileToBase64(step.media_path);
    const mime = media.getMimeType(step.media_path);
    let caption = (step.caption || '').replace(/\{\{nome\}\}/gi, name);
    await evo.sendMedia(instance, lead.numero, step.type, b64, mime, caption || null);
    db.prepare(`INSERT INTO message_logs(lead_id,direction,content) VALUES(?,?,?)`)
      .run(lead.id, 'out', `[${step.type}] ${caption}`);
  }

  incrementDailyCount(instance.id);
}

// ─── adquirir lead pending com lock ──────────────────────────────────────────

function acquireNewLead(campaignId, instanceId) {
  let lead = null;
  db.transaction(() => {
    lead = db.prepare(
      `SELECT * FROM leads WHERE campaign_id=? AND status='pending'
       ORDER BY RANDOM() LIMIT 1`
    ).get(campaignId);
    if (!lead) return;
    const ok = db.prepare(
      `UPDATE leads SET status='in_progress', instance_id=?, attempts=attempts+1,
       current_step=0, next_step_at=NULL WHERE id=? AND status='pending'`
    ).run(instanceId, lead.id);
    if (ok.changes === 0) lead = null;
  })();
  return lead;
}

// ─── loop principal ───────────────────────────────────────────────────────────

async function runOnce() {
  if (running) return;
  running = true;
  try {
    const campaigns = db.prepare(`SELECT * FROM campaigns WHERE status='active'`).all();

    for (const campaign of campaigns) {
      if (!isBusinessHour(campaign.business_start, campaign.business_end)) continue;

      const steps = db.prepare(
        `SELECT * FROM campaign_steps WHERE campaign_id=? ORDER BY step_order ASC`
      ).all(campaign.id);

      if (steps.length === 0) continue;

      const instances = db.prepare(
        `SELECT i.* FROM instances i
         JOIN campaign_instances ci ON ci.instance_id=i.id
         WHERE ci.campaign_id=?`
      ).all(campaign.id);

      if (instances.length === 0) continue;

      // ── 1. Leads in_progress que já têm o próximo passo vencido ──
      const due = db.prepare(
        `SELECT * FROM leads
         WHERE campaign_id=? AND status='in_progress'
           AND next_step_at IS NOT NULL AND next_step_at <= datetime('now')
         ORDER BY next_step_at ASC LIMIT 50`
      ).all(campaign.id);

      for (const lead of due) {
        const instance = instances.find(i => i.id === lead.instance_id) || instances[0];
        const stepIdx  = lead.current_step; // 0-based index do próximo passo
        if (stepIdx >= steps.length) {
          // Todos os passos concluídos
          db.prepare(
            `UPDATE leads SET status='sent', sent_at=datetime('now'), next_step_at=NULL WHERE id=?`
          ).run(lead.id);
          continue;
        }

        const step = steps[stepIdx];
        try {
          await sendStep(instance, lead, step);
          const nextIdx = stepIdx + 1;
          if (nextIdx >= steps.length) {
            db.prepare(
              `UPDATE leads SET current_step=?, status='sent', sent_at=datetime('now'), next_step_at=NULL WHERE id=?`
            ).run(nextIdx, lead.id);
          } else {
            const delay = steps[nextIdx].delay_seconds || 0;
            db.prepare(
              `UPDATE leads SET current_step=?, next_step_at=? WHERE id=?`
            ).run(nextIdx, nextStepAt(delay), lead.id);
          }
        } catch (err) {
          db.prepare(
            `UPDATE leads SET status='failed', error_message=? WHERE id=?`
          ).run(err.message, lead.id);
        }
      }

      // ── 2. Novos leads (pending) ──
      const pendingCount = db.prepare(
        `SELECT COUNT(*) as n FROM leads WHERE campaign_id=? AND status='pending'`
      ).get(campaign.id);

      if (pendingCount.n === 0) {
        const active = db.prepare(
          `SELECT COUNT(*) as n FROM leads WHERE campaign_id=? AND status IN ('pending','in_progress')`
        ).get(campaign.id);
        if (active.n === 0) {
          db.prepare(`UPDATE campaigns SET status='finished' WHERE id=?`).run(campaign.id);
        }
        continue;
      }

      const batchSize  = rand(campaign.batch_size_min, campaign.batch_size_max);
      const pauseEvery = rand(campaign.pause_every_min, campaign.pause_every_max);
      let totalSent    = 0;

      for (const instance of instances) {
        const remaining = campaign.daily_limit - getDailyCount(instance.id);
        if (remaining <= 0) continue;

        const toSend = Math.min(batchSize, remaining);

        for (let i = 0; i < toSend; i++) {
          const lead = acquireNewLead(campaign.id, instance.id);
          if (!lead) break;

          const firstStep = steps[0];
          try {
            await sendStep(instance, lead, firstStep);
            totalSent++;

            const nextIdx   = 1;
            if (nextIdx >= steps.length) {
              // Só tinha 1 passo
              db.prepare(
                `UPDATE leads SET current_step=1, status='sent', sent_at=datetime('now'), next_step_at=NULL WHERE id=?`
              ).run(lead.id);
            } else {
              const delay = steps[nextIdx].delay_seconds || 0;
              db.prepare(
                `UPDATE leads SET current_step=1, next_step_at=? WHERE id=?`
              ).run(nextStepAt(delay), lead.id);
            }
          } catch (err) {
            db.prepare(
              `UPDATE leads SET status='failed', error_message=? WHERE id=?`
            ).run(err.message, lead.id);
          }

          // Pausa longa periódica
          if (totalSent > 0 && totalSent % pauseEvery === 0) {
            const pauseMs = rand(campaign.pause_duration_min, campaign.pause_duration_max) * 1000;
            console.log(`[Dispatcher] Pausa longa ${pauseMs/1000}s`);
            await sleep(pauseMs);
          } else if (i < toSend - 1) {
            await sleep(rand(campaign.interval_min, campaign.interval_max) * 1000);
          }
        }

        // Pausa entre instâncias
        if (instances.indexOf(instance) < instances.length - 1) {
          await sleep(rand(3000, 8000));
        }
      }

      console.log(`[Dispatcher] "${campaign.name}": ${totalSent} novos + ${due.length} steps agendados processados`);
    }
  } catch (err) {
    console.error('[Dispatcher] Erro:', err.message);
  } finally {
    running = false;
  }
}

function start() {
  if (timer) return;
  console.log('[Dispatcher] Iniciado');
  runOnce();
  // Roda a cada 20s para pegar steps agendados com precisão
  timer = setInterval(runOnce, 20_000);
}

function stop() {
  if (timer) { clearInterval(timer); timer = null; }
}

module.exports = { start, stop };
