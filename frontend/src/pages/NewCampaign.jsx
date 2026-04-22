import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, ChevronRight, ChevronLeft, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';

const STEPS = ['Dados', 'Contatos', 'Resposta'];

const DEFAULTS = {
  name: '', initial_message: '', instance_ids: [],
  daily_limit: 150, interval_min: 40, interval_max: 90,
  batch_size_min: 5, batch_size_max: 10,
  pause_every_min: 20, pause_every_max: 30,
  pause_duration_min: 120, pause_duration_max: 300,
  business_start: 8, business_end: 20,
};

export default function NewCampaign() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(DEFAULTS);
  const [instances, setInstances] = useState([]);
  const [csvFile, setCsvFile] = useState(null);
  const [mediaFile, setMediaFile] = useState(null);
  const [reply, setReply] = useState({ reply_type: '', reply_caption: '', reply_link: '' });
  const [campaignId, setCampaignId] = useState(null);
  const [saving, setSaving] = useState(false);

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

  async function goNext() {
    if (step === 0) {
      // Cria campanha no backend
      if (!form.name || !form.initial_message) return toast.error('Preencha nome e mensagem');
      if (form.instance_ids.length === 0) return toast.error('Selecione ao menos uma instância');
      setSaving(true);
      try {
        const { data } = await api.post('/campaigns', form);
        setCampaignId(data.id);
        setStep(1);
      } finally { setSaving(false); }
    } else if (step === 1) {
      if (!csvFile) return toast.error('Faça upload do CSV');
      setSaving(true);
      try {
        const fd = new FormData();
        fd.append('csv', csvFile);
        const { data } = await api.post(`/campaigns/${campaignId}/upload-csv`, fd);
        toast.success(`${data.inserted} leads importados`);
        setStep(2);
      } finally { setSaving(false); }
    } else {
      // Passo 3 — upload de mídia (opcional) e finaliza
      setSaving(true);
      try {
        if (mediaFile) {
          const fd = new FormData();
          fd.append('media', mediaFile);
          fd.append('reply_type', reply.reply_type);
          fd.append('reply_caption', reply.reply_caption);
          fd.append('reply_link', reply.reply_link);
          await api.post(`/campaigns/${campaignId}/upload-media`, fd);
        }
        toast.success('Campanha criada!');
        nav(`/campaigns/${campaignId}`);
      } finally { setSaving(false); }
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Nova Campanha</h1>

      {/* Stepper */}
      <div className="flex items-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold
              ${i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-brand-600 text-white ring-2 ring-brand-400' : 'bg-gray-700 text-gray-400'}`}>
              {i < step ? <Check size={13} /> : i + 1}
            </div>
            <span className={`text-sm ${i === step ? 'text-gray-100 font-medium' : 'text-gray-500'}`}>{s}</span>
            {i < STEPS.length - 1 && <div className="w-8 h-px bg-gray-700" />}
          </div>
        ))}
      </div>

      <div className="card space-y-4">
        {step === 0 && (
          <>
            <Field label="Nome da campanha">
              <input className="input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Black Friday 2025" />
            </Field>
            <Field label="Mensagem inicial">
              <textarea
                className="input min-h-[100px] resize-none"
                value={form.initial_message}
                onChange={e => set('initial_message', e.target.value)}
                placeholder="Olá {{nome}}, temos uma oferta especial para você!"
              />
              <p className="text-xs text-gray-500 mt-1">Use {'{{nome}}'} para personalizar com o nome do lead.</p>
            </Field>

            <Field label="Instâncias">
              {instances.length === 0 && <p className="text-xs text-gray-500">Nenhuma instância cadastrada. <a href="/instances" className="text-brand-500 underline">Cadastrar</a></p>}
              <div className="space-y-2">
                {instances.map(inst => (
                  <label key={inst.id} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.instance_ids.includes(inst.id)}
                      onChange={() => toggleInstance(inst.id)}
                      className="w-4 h-4 accent-brand-600"
                    />
                    <span className="text-sm">{inst.name} <span className="text-gray-500">({inst.instance_name})</span></span>
                  </label>
                ))}
              </div>
            </Field>

            <details className="border border-gray-800 rounded-lg">
              <summary className="px-4 py-3 cursor-pointer text-sm text-gray-400 select-none">Configurações avançadas (anti-bloqueio)</summary>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Limite diário" val={form.daily_limit} onChange={v => set('daily_limit', v)} />
                  <NumField label="Início comercial (h)" val={form.business_start} onChange={v => set('business_start', v)} />
                  <NumField label="Fim comercial (h)" val={form.business_end} onChange={v => set('business_end', v)} />
                </div>
                <p className="text-xs text-gray-500 font-medium">Intervalo entre mensagens (s)</p>
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Mín" val={form.interval_min} onChange={v => set('interval_min', v)} />
                  <NumField label="Máx" val={form.interval_max} onChange={v => set('interval_max', v)} />
                </div>
                <p className="text-xs text-gray-500 font-medium">Tamanho do lote por instância</p>
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Mín" val={form.batch_size_min} onChange={v => set('batch_size_min', v)} />
                  <NumField label="Máx" val={form.batch_size_max} onChange={v => set('batch_size_max', v)} />
                </div>
                <p className="text-xs text-gray-500 font-medium">Pausa longa a cada N envios</p>
                <div className="grid grid-cols-2 gap-3">
                  <NumField label="Envios (mín)" val={form.pause_every_min} onChange={v => set('pause_every_min', v)} />
                  <NumField label="Envios (máx)" val={form.pause_every_max} onChange={v => set('pause_every_max', v)} />
                  <NumField label="Duração mín (s)" val={form.pause_duration_min} onChange={v => set('pause_duration_min', v)} />
                  <NumField label="Duração máx (s)" val={form.pause_duration_max} onChange={v => set('pause_duration_max', v)} />
                </div>
              </div>
            </details>
          </>
        )}

        {step === 1 && (
          <>
            <p className="text-sm text-gray-400">Faça upload de um CSV com a coluna <code className="bg-gray-800 px-1 rounded">numero</code> (e opcionalmente <code className="bg-gray-800 px-1 rounded">nome</code>).</p>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl p-8 cursor-pointer hover:border-brand-500 transition-colors">
              <Upload size={28} className="text-gray-500 mb-2" />
              {csvFile ? (
                <span className="text-sm text-brand-400">{csvFile.name}</span>
              ) : (
                <span className="text-sm text-gray-500">Clique para selecionar o CSV</span>
              )}
              <input type="file" accept=".csv,.txt" className="hidden" onChange={e => setCsvFile(e.target.files[0])} />
            </label>
            <p className="text-xs text-gray-600">Números sem DDI receberão +55 automaticamente. Duplicados são aceitos.</p>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-sm text-gray-400">Configure a resposta automática enviada quando o lead responder. <span className="text-gray-500">(Opcional)</span></p>
            <Field label="Tipo de mídia">
              <select className="input" value={reply.reply_type} onChange={e => setReply(r => ({ ...r, reply_type: e.target.value }))}>
                <option value="">Sem resposta automática</option>
                <option value="image">Imagem</option>
                <option value="video">Vídeo</option>
                <option value="audio">Áudio</option>
              </select>
            </Field>
            {reply.reply_type && (
              <>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-700 rounded-xl p-6 cursor-pointer hover:border-brand-500 transition-colors">
                  <Upload size={24} className="text-gray-500 mb-2" />
                  {mediaFile ? (
                    <span className="text-sm text-brand-400">{mediaFile.name}</span>
                  ) : (
                    <span className="text-sm text-gray-500">Selecionar arquivo de mídia</span>
                  )}
                  <input type="file" className="hidden" onChange={e => setMediaFile(e.target.files[0])} />
                </label>
                <Field label="Caption / texto da resposta">
                  <textarea className="input min-h-[80px] resize-none" value={reply.reply_caption} onChange={e => setReply(r => ({ ...r, reply_caption: e.target.value }))} placeholder="Veja nossa oferta..." />
                </Field>
                <Field label="Link (opcional)">
                  <input className="input" value={reply.reply_link} onChange={e => setReply(r => ({ ...r, reply_link: e.target.value }))} placeholder="https://..." />
                </Field>
              </>
            )}
          </>
        )}
      </div>

      <div className="flex justify-between">
        <button className="btn-secondary" onClick={() => step === 0 ? nav('/campaigns') : setStep(s => s - 1)} disabled={saving}>
          <ChevronLeft size={16} /> {step === 0 ? 'Cancelar' : 'Voltar'}
        </button>
        <button className="btn-primary" onClick={goNext} disabled={saving}>
          {step < 2 ? 'Próximo' : 'Finalizar'} <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

function NumField({ label, val, onChange }) {
  return (
    <div>
      <label className="label text-xs">{label}</label>
      <input type="number" className="input text-sm" value={val} onChange={e => onChange(Number(e.target.value))} />
    </div>
  );
}
