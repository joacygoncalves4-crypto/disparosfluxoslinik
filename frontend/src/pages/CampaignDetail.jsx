import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Pause, XCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

const STATUSES = ['', 'pending', 'in_progress', 'sent', 'failed', 'replied', 'reply_sent'];

const STEP_ICONS = { text: '💬', audio: '🔊', image: '🖼️', video: '🎥' };

export default function CampaignDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [campaign, setCampaign] = useState(null);
  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const intervalRef = useRef(null);

  const load = async () => {
    const { data } = await api.get(`/campaigns/${id}`);
    setCampaign(data);
  };

  const loadLeads = async () => {
    const params = new URLSearchParams({ page, limit: 50 });
    if (filterStatus) params.append('status', filterStatus);
    const { data } = await api.get(`/campaigns/${id}/leads?${params}`);
    setLeads(data.leads);
    setTotal(data.total);
  };

  useEffect(() => {
    load();
    loadLeads();
  }, [id, page, filterStatus]);

  // Auto-refresh a cada 10s enquanto ativa
  useEffect(() => {
    if (!campaign) return;
    if (campaign.status === 'active') {
      intervalRef.current = setInterval(() => { load(); loadLeads(); }, 10000);
    }
    return () => clearInterval(intervalRef.current);
  }, [campaign?.status]);

  async function action(act) {
    await api.patch(`/campaigns/${id}/status`, { action: act });
    toast.success({ start: 'Campanha iniciada!', pause: 'Pausada', resume: 'Retomada', cancel: 'Cancelada' }[act]);
    load();
  }

  if (!campaign) return <div className="text-gray-500">Carregando...</div>;

  const s = campaign.stats || {};
  const pct = s.total > 0 ? Math.round(((s.sent || 0) + (s.reply_sent || 0)) / s.total * 100) : 0;

  const canStart = ['draft', 'paused'].includes(campaign.status);
  const canPause = campaign.status === 'active';
  const canResume = campaign.status === 'paused';
  const canCancel = ['draft', 'active', 'paused'].includes(campaign.status);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-start gap-4">
        <button className="btn-secondary py-1.5" onClick={() => nav('/campaigns')}>
          <ArrowLeft size={16} /> Voltar
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{campaign.name}</h1>
            <StatusBadge status={campaign.status} />
          </div>
        </div>
        <div className="flex gap-2">
          {canStart && (
            <button className="btn-primary" onClick={() => action('start')}>
              <Play size={15} /> Iniciar
            </button>
          )}
          {canResume && (
            <button className="btn-primary" onClick={() => action('resume')}>
              <Play size={15} /> Retomar
            </button>
          )}
          {canPause && (
            <button className="btn-secondary" onClick={() => action('pause')}>
              <Pause size={15} /> Pausar
            </button>
          )}
          {canCancel && (
            <button className="btn-danger" onClick={() => action('cancel')}>
              <XCircle size={15} /> Cancelar
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total leads', val: s.total || 0, color: 'text-gray-300' },
          { label: 'Enviados', val: s.sent || 0, color: 'text-brand-400' },
          { label: 'Responderam', val: (s.replied || 0) + (s.reply_sent || 0), color: 'text-blue-400' },
          { label: 'Falhas', val: s.failed || 0, color: 'text-red-400' },
        ].map(stat => (
          <div key={stat.label} className="card text-center">
            <p className={`text-3xl font-bold ${stat.color}`}>{stat.val}</p>
            <p className="text-xs text-gray-500 mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Sequência de passos */}
      {(campaign.steps || []).length > 0 && (
        <div className="card space-y-2">
          <p className="text-sm font-semibold text-gray-300">Sequência de mensagens</p>
          <div className="flex items-center gap-2 flex-wrap">
            {campaign.steps.map((s, i) => (
              <div key={s.id} className="flex items-center gap-1">
                <div className="flex items-center gap-1.5 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs">
                  <span>{STEP_ICONS[s.type] || '📨'}</span>
                  <span className="font-medium capitalize">{s.type}</span>
                  {s.type === 'text' && s.content && (
                    <span className="text-gray-500 max-w-[120px] truncate">— {s.content}</span>
                  )}
                </div>
                {i < campaign.steps.length - 1 && (
                  <div className="flex items-center gap-1 text-gray-600 text-xs">
                    <span>→</span>
                    {campaign.steps[i+1].delay_seconds > 0 && (
                      <span className="text-yellow-500">
                        {campaign.steps[i+1].delay_seconds >= 60
                          ? `${Math.round(campaign.steps[i+1].delay_seconds/60)}min`
                          : `${campaign.steps[i+1].delay_seconds}s`}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Barra de progresso */}
      <div className="card space-y-2">
        <div className="flex justify-between text-sm text-gray-400">
          <span>Progresso</span>
          <span>{pct}%</span>
        </div>
        <div className="h-3 bg-gray-800 rounded-full overflow-hidden">
          <div className="h-full bg-brand-600 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-gray-600">
          Instâncias: {(campaign.instances || []).map(i => i.name).join(', ') || 'nenhuma'}
        </p>
      </div>

      {/* Tabela de leads */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Leads ({total})</h2>
          <div className="flex gap-2">
            <select
              className="input w-auto text-xs py-1"
              value={filterStatus}
              onChange={e => { setFilterStatus(e.target.value); setPage(1); }}
            >
              {STATUSES.map(s => (
                <option key={s} value={s}>{s || 'Todos os status'}</option>
              ))}
            </select>
            <button className="btn-secondary text-xs py-1" onClick={() => { load(); loadLeads(); }}>
              <RefreshCw size={13} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-800">
                <th className="pb-2 pr-4">Número</th>
                <th className="pb-2 pr-4">Nome</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Enviado em</th>
                <th className="pb-2">Erro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {leads.map(l => (
                <tr key={l.id}>
                  <td className="py-2 pr-4 font-mono text-xs">{l.numero}</td>
                  <td className="py-2 pr-4 text-gray-400">{l.nome || '—'}</td>
                  <td className="py-2 pr-4"><StatusBadge status={l.status} /></td>
                  <td className="py-2 pr-4 text-xs text-gray-500">{l.sent_at ? new Date(l.sent_at + 'Z').toLocaleString('pt-BR') : '—'}</td>
                  <td className="py-2 text-xs text-red-400 max-w-[200px] truncate" title={l.error_message}>{l.error_message || '—'}</td>
                </tr>
              ))}
              {leads.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-gray-600">Nenhum lead encontrado.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {total > 50 && (
          <div className="flex justify-center gap-2 pt-2">
            <button className="btn-secondary text-xs py-1" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Anterior</button>
            <span className="text-xs text-gray-500 self-center">Pág {page}</span>
            <button className="btn-secondary text-xs py-1" disabled={page * 50 >= total} onClick={() => setPage(p => p + 1)}>Próxima →</button>
          </div>
        )}
      </div>
    </div>
  );
}
