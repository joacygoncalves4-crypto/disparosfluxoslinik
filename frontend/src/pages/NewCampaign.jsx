import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, ChevronRight, ChevronLeft, Check, Plus, Trash2, GripVertical, Clock, Type, Volume2, Image, Video } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';

const STEPS_WIZARD = ['Dados', 'Sequência', 'Contatos', 'Resposta'];

const STEP_TYPES = [
  { value: 'text',  label: 'Texto',   icon: Type,    color: 'text-blue-400' },
  { value: 'audio', label: 'Áudio',   icon: Volume2, color: 'text-green-400' },
  { value: 'image', label: 'Imagem',  icon: Image,   color: 'text-purple-400' },
  { value: 'video', label: 'Vídeo',   icon: Video,   color: 'text-red-400' },
];

const DEFAULTS = {
  name: '', instance_ids: [],
  daily_limit: 150, interval_min: 40, interval_max: 90,
  batch_size_min: 5, batch_size_max: 10,
  pause_every_min: 20, pause_every_max: 30,
  pause_duration_min: 120, pause_duration_max: 300,
  business_start: 8, business_end: 20,
};

function emptyStep() {
  return { type: 'text', content: '', caption: '', delay_seconds: 0, file: null, media_path: null, _id: Math.random() };
}

export default function NewCampaign() {
  const nav = useNavigate();
  const [step, setStep]           = useState(0);
  const [form, setForm]           = useState(DEFAULTS);
  const [instances, setInstances] = useState([]);
  const [sequence, setSequence]   = useState([emptyStep()]);
  const [csvFile, setCsvFile]     = useState(null);
  const [reply, setReply]         = useState({ reply_type: '', reply_caption: '', reply_link: '', file: null });
  const [campaignId, setCampaignId] = useState(null);
  const [saving, setSaving]       = useState(false);

  useEffect(() => { api.get('/instances').then(r => setInstances(r.data)); }, []);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  function toggleInstance(id) {
    setForm(f => ({
      ...f,
      instance_ids: f.instance_ids.includes(id)
        ? f.instance_ids.filter(x => x !== id)
        : [...f.instance_ids, id],
    }));
  }

  // ── Sequência helpers ──
  function addStep()           { setSequence(s => [...s, emptyStep()]); }
  function removeStep(idx)     { setSequence(s => s.filter((_, i) => i !== idx)); }
  function updateStep(idx, k, v) {
    setSequence(s => s.map((st, i) => i === idx ? { ...st, [k]: v } : st));
  }
  function moveStep(idx, dir) {
    setSequence(s => {
      const arr = [...s];
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return arr;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return arr;
    });
  }

  // ── Navegação wizard ──
  async function goNext() {
    setSaving(true);
    try {
      if (step === 0) {
        if (!form.name) return toast.error('Preencha o nome da campanha');
        if (form.instance_ids.length === 0) return toast.error('Selecione ao menos uma instância');
        const { data } = await api.post('/campaigns', form);
        setCampaignId(data.id);
        setStep(1);
      }

      else if (step === 1) {
        if (sequence.length === 0) return toast.error('Adicione ao menos um passo');
        const hasMedia = sequence.some(s => s.type !== 'text');
        const mediaSteps = sequence.filter(s => s.type !== 'text' && !s.file);
        if (mediaSteps.length > 0) return toast.error('Faça upload do arquivo para cada passo de mídia');

        const fd = new FormData();
        fd.append('steps', JSON.stringify(sequence.map((s, i) => ({
          type: s.type,
          content: s.content,
          caption: s.caption,
          delay_seconds: s.delay_seconds,
          media_path: s.media_path || null,
        }))));
        sequence.forEach((s, i) => { if (s.file) fd.append(`media_${i}`, s.file); });
        await api.post(`/campaigns/${campaignId}/steps`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success('Sequência salva!');
        setStep(2);
      }

      else if (step === 2) {
        if (!csvFile) return toast.error('Faça upload do CSV');
        const fd = new FormData();
        fd.append('csv', csvFile);
        const { data } = await api.post(`/campaigns/${campaignId}/upload-csv`, fd);
        toast.success(`${data.inserted} leads importados`);
        setStep(3);
      }

      else {
        if (reply.file) {
          const fd = new FormData();
          fd.append('media', reply.file);
          fd.append('reply_type', reply.reply_type);
          fd.append('reply_caption', reply.reply_caption);
          fd.append('reply_link', reply.reply_link);
          await api.post(`/campaigns/${campaignId}/upload-media`, fd);
        }
        toast.success('Campanha criada! 🚀');
        nav(`/campaigns/${campaignId}`);
      }
    } finally { setSaving(false); }
  }

  const typeInfo = (t) => STEP_TYPES.find(x => x.value === t) || STEP_TYPES[0];

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Nova Campanha</h1>

      {/* Stepper */}
      <div className="flex items-center gap-1 flex-wrap">
        {STEPS_WIZARD.map((s, i) => (
          <div key={s} className="flex items-center gap-1">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
              ${i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-brand-600 text-white ring-2 ring-brand-400' : 'bg-gray-700 text-gray-400'}`}>
              {i < step ? <Check size={13} /> : i + 1}
            </div>
            <span className={`text-sm ${i === step ? 'text-gray-100 font-medium' : 'text-gray-500'}`}>{s}</span>
            {i < STEPS_WIZARD.length - 1 && <div className="w-6 h-px bg-gray-700 mx-1" />}
          </div>
        ))}
      </div>

      <div className="card space-y-4">

        {/* ── PASSO 0: Dados básicos ── */}
        {step === 0 && (
          <>
            <Field label="Nome da campanha">
              <input className="input" value={form.name}
                onChange={e => set('name', e.target.value)} placeholder="Ex: Oferta Julho" />
            </Field>

            <Field label="Instâncias (chips)">
              {instances.length === 0
                ? <p className="text-xs text-gray-500">Nenhuma instância. <a href="/instances" className="text-brand-500 underline">Cadastrar</a></p>
                : <div className="space-y-2">{instances.map(inst => (
                  <label key={inst.id} className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={form.instance_ids.includes(inst.id)}
                      onChange={() => toggleInstance(inst.id)} className="w-4 h-4 accent-brand-600" />
                    <span className="text-sm">{inst.name} <span className="text-gray-500">({inst.instance_name})</span></span>
                  </label>
                ))}</div>
              }
            </Field>

            <details className="border border-gray-800 rounded-lg">
              <summary className="px-4 py-3 cursor-pointer text-sm text-gray-400 select-none">⚙️ Anti-bloqueio</summary>
              <div className="p-4 grid grid-cols-2 gap-3">
                <NumField label="Limite diário" val={form.daily_limit} onChange={v => set('daily_limit', v)} />
                <NumField label="Horário início (h)" val={form.business_start} onChange={v => set('business_start', v)} />
                <NumField label="Horário fim (h)" val={form.business_end} onChange={v => set('business_end', v)} />
                <NumField label="Intervalo mín (s)" val={form.interval_min} onChange={v => set('interval_min', v)} />
                <NumField label="Intervalo máx (s)" val={form.interval_max} onChange={v => set('interval_max', v)} />
              </div>
            </details>
          </>
        )}

        {/* ── PASSO 1: Sequência de mensagens ── */}
        {step === 1 && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-gray-100">Sequência de mensagens</p>
                <p className="text-xs text-gray-500 mt-0.5">Configure a ordem e o delay entre cada mensagem</p>
              </div>
              <button className="btn-primary text-xs py-1.5" onClick={addStep}>
                <Plus size={14} /> Adicionar passo
              </button>
            </div>

            <div className="space-y-3">
              {sequence.map((s, idx) => {
                const info = typeInfo(s.type);
                const Icon = info.icon;
                return (
                  <div key={s._id} className="border border-gray-700 rounded-xl p-4 space-y-3 bg-gray-800/50">
                    <div className="flex items-center gap-2">
                      <div className="flex flex-col gap-0.5">
                        <button onClick={() => moveStep(idx, -1)} disabled={idx === 0} className="text-gray-600 hover:text-gray-300 disabled:opacity-20 text-xs">▲</button>
                        <button onClick={() => moveStep(idx, 1)} disabled={idx === sequence.length-1} className="text-gray-600 hover:text-gray-300 disabled:opacity-20 text-xs">▼</button>
                      </div>
                      <div className={`w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center shrink-0 ${info.color}`}>
                        <Icon size={16} />
                      </div>
                      <span className="font-medium text-sm flex-1">Passo {idx + 1}</span>

                      {/* Tipo */}
                      <div className="flex gap-1">
                        {STEP_TYPES.map(t => (
                          <button key={t.value}
                            onClick={() => updateStep(idx, 'type', t.value)}
                            className={`px-2 py-1 rounded text-xs font-medium transition-colors
                              ${s.type === t.value ? 'bg-brand-600 text-white' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'}`}>
                            {t.label}
                          </button>
                        ))}
                      </div>

                      <button onClick={() => removeStep(idx)} disabled={sequence.length === 1}
                        className="text-red-500 hover:text-red-400 disabled:opacity-20 ml-1">
                        <Trash2 size={15} />
                      </button>
                    </div>

                    {/* Conteúdo */}
                    {s.type === 'text' ? (
                      <textarea
                        className="input min-h-[80px] resize-none text-sm"
                        placeholder={`Mensagem de texto...\nUse {{nome}} para personalizar`}
                        value={s.content}
                        onChange={e => updateStep(idx, 'content', e.target.value)}
                      />
                    ) : (
                      <div className="space-y-2">
                        <label className="flex items-center gap-3 border border-dashed border-gray-600 rounded-lg px-3 py-2 cursor-pointer hover:border-brand-500 transition-colors">
                          <Upload size={16} className="text-gray-500 shrink-0" />
                          <span className="text-sm text-gray-400 truncate">
                            {s.file ? s.file.name : `Selecionar arquivo de ${s.type}`}
                          </span>
                          <input type="file" className="hidden"
                            accept={s.type === 'audio' ? 'audio/*' : s.type === 'video' ? 'video/*' : 'image/*'}
                            onChange={e => updateStep(idx, 'file', e.target.files[0])} />
                        </label>
                        <input className="input text-sm" placeholder="Caption (opcional) — use {{nome}}"
                          value={s.caption} onChange={e => updateStep(idx, 'caption', e.target.value)} />
                      </div>
                    )}

                    {/* Delay antes deste passo */}
                    {idx > 0 && (
                      <div className="flex items-center gap-2 pt-1 border-t border-gray-700/50">
                        <Clock size={14} className="text-yellow-400 shrink-0" />
                        <span className="text-xs text-gray-400">Aguardar</span>
                        <input type="number" min={0}
                          className="input w-24 text-sm py-1"
                          value={s.delay_seconds}
                          onChange={e => updateStep(idx, 'delay_seconds', Number(e.target.value))} />
                        <span className="text-xs text-gray-400">segundos após passo anterior</span>
                        <span className="text-xs text-yellow-500 ml-1">
                          {s.delay_seconds >= 60
                            ? `(${Math.round(s.delay_seconds/60)} min)`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="bg-gray-800/50 rounded-lg p-3 text-xs text-gray-400 space-y-1">
              <p className="font-medium text-gray-300">💡 Exemplo do seu fluxo:</p>
              <p>Passo 1: Áudio → Passo 2: delay 60s → Texto</p>
              <p>Use <code className="bg-gray-700 px-1 rounded">{'{{nome}}'}</code> para personalizar com o nome do lead</p>
            </div>
          </>
        )}

        {/* ── PASSO 2: CSV ── */}
        {step === 2 && (
          <>
            <p className="text-sm text-gray-400">CSV com colunas <code className="bg-gray-800 px-1 rounded">numero</code> e opcionalmente <code className="bg-gray-800 px-1 rounded">nome</code>.</p>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl p-8 cursor-pointer hover:border-brand-500 transition-colors">
              <Upload size={28} className="text-gray-500 mb-2" />
              {csvFile
                ? <span className="text-sm text-brand-400">{csvFile.name}</span>
                : <span className="text-sm text-gray-500">Clique para selecionar o CSV</span>}
              <input type="file" accept=".csv,.txt" className="hidden" onChange={e => setCsvFile(e.target.files[0])} />
            </label>
            <p className="text-xs text-gray-600">Números sem DDI recebem +55 automaticamente.</p>
          </>
        )}

        {/* ── PASSO 3: Resposta automática ── */}
        {step === 3 && (
          <>
            <p className="text-sm text-gray-400">Quando o lead responder, enviar automaticamente: <span className="text-gray-500">(opcional)</span></p>
            <Field label="Tipo de mídia da resposta">
              <select className="input" value={reply.reply_type}
                onChange={e => setReply(r => ({ ...r, reply_type: e.target.value }))}>
                <option value="">Sem resposta automática</option>
                <option value="image">Imagem</option>
                <option value="video">Vídeo</option>
                <option value="audio">Áudio</option>
              </select>
            </Field>
            {reply.reply_type && (
              <>
                <label className="flex items-center gap-3 border border-dashed border-gray-700 rounded-xl p-4 cursor-pointer hover:border-brand-500 transition-colors">
                  <Upload size={20} className="text-gray-500" />
                  <span className="text-sm text-gray-400">{reply.file ? reply.file.name : 'Selecionar arquivo'}</span>
                  <input type="file" className="hidden" onChange={e => setReply(r => ({ ...r, file: e.target.files[0] }))} />
                </label>
                <Field label="Texto da resposta">
                  <textarea className="input min-h-[70px] resize-none" value={reply.reply_caption}
                    onChange={e => setReply(r => ({ ...r, reply_caption: e.target.value }))} placeholder="Texto..." />
                </Field>
                <Field label="Link (opcional)">
                  <input className="input" value={reply.reply_link}
                    onChange={e => setReply(r => ({ ...r, reply_link: e.target.value }))} placeholder="https://..." />
                </Field>
              </>
            )}
          </>
        )}
      </div>

      <div className="flex justify-between">
        <button className="btn-secondary" disabled={saving}
          onClick={() => step === 0 ? nav('/campaigns') : setStep(s => s - 1)}>
          <ChevronLeft size={16} /> {step === 0 ? 'Cancelar' : 'Voltar'}
        </button>
        <button className="btn-primary" disabled={saving} onClick={goNext}>
          {step < STEPS_WIZARD.length - 1 ? 'Próximo' : 'Finalizar 🚀'} <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return <div><label className="label">{label}</label>{children}</div>;
}
function NumField({ label, val, onChange }) {
  return <div><label className="label text-xs">{label}</label>
    <input type="number" className="input text-sm" value={val} onChange={e => onChange(Number(e.target.value))} />
  </div>;
}
