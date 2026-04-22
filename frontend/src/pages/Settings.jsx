import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';

const FIELDS = [
  { key: 'default_daily_limit', label: 'Limite diário padrão por instância', hint: 'máx mensagens/dia' },
  { key: 'interval_min', label: 'Intervalo mínimo entre mensagens (s)', hint: 'recomendado: 40' },
  { key: 'interval_max', label: 'Intervalo máximo entre mensagens (s)', hint: 'recomendado: 90' },
  { key: 'batch_size_min', label: 'Lote mínimo por instância', hint: 'recomendado: 5' },
  { key: 'batch_size_max', label: 'Lote máximo por instância', hint: 'recomendado: 10' },
  { key: 'pause_every_min', label: 'Pausa longa a cada (mín) envios', hint: 'recomendado: 20' },
  { key: 'pause_every_max', label: 'Pausa longa a cada (máx) envios', hint: 'recomendado: 30' },
  { key: 'pause_duration_min', label: 'Duração mínima da pausa longa (s)', hint: 'recomendado: 120' },
  { key: 'pause_duration_max', label: 'Duração máxima da pausa longa (s)', hint: 'recomendado: 300' },
  { key: 'business_start', label: 'Horário comercial — início (h)', hint: 'ex: 8' },
  { key: 'business_end', label: 'Horário comercial — fim (h)', hint: 'ex: 20' },
];

export default function Settings() {
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { api.get('/settings').then(r => setValues(r.data)); }, []);

  async function save() {
    setSaving(true);
    try {
      await api.put('/settings', values);
      toast.success('Configurações salvas');
    } finally { setSaving(false); }
  }

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">Configurações globais</h1>
      <p className="text-sm text-gray-500">
        Esses valores são os padrões para novas campanhas. Cada campanha pode ter seus próprios valores.
      </p>

      <div className="card space-y-4">
        {FIELDS.map(f => (
          <div key={f.key}>
            <label className="label">{f.label}</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="input"
                value={values[f.key] || ''}
                onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
              />
              <span className="text-xs text-gray-600 whitespace-nowrap">{f.hint}</span>
            </div>
          </div>
        ))}
      </div>

      <button className="btn-primary" onClick={save} disabled={saving}>
        <Save size={16} /> Salvar configurações
      </button>

      <div className="card border-yellow-700/50 bg-yellow-950/30 space-y-2">
        <h3 className="font-semibold text-yellow-400 text-sm">Configuração do Webhook</h3>
        <p className="text-xs text-gray-400">
          Na Evolution API, configure o webhook da sua instance apontando para:
        </p>
        <code className="block bg-gray-900 rounded px-3 py-2 text-xs text-brand-400 break-all">
          http://SEU_SERVIDOR:3001/webhook/evolution
        </code>
        <p className="text-xs text-gray-500">Eventos: <strong>messages.upsert</strong></p>
      </div>
    </div>
  );
}
