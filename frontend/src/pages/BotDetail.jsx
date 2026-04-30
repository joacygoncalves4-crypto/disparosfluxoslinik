import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import {
  Bot, ArrowLeft, Users, MessageCircle, AlertTriangle,
  ToggleLeft, ToggleRight, RefreshCw, Trash2, Activity
} from 'lucide-react';

const STATUS_COLORS = {
  welcomed: 'bg-blue-900/40 text-blue-400',
  replied:  'bg-green-900/40 text-green-400',
  failed:   'bg-red-900/40 text-red-400',
};

export default function BotDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bot, setBot] = useState(null);
  const [leads, setLeads] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [instanceStatus, setInstanceStatus] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const LIMIT = 30;

  const load = useCallback(async () => {
    try {
      const [botRes, leadsRes] = await Promise.all([
        api.get(`/bots/${id}`),
        api.get(`/bots/${id}/leads?page=${page}&limit=${LIMIT}`),
      ]);
      setBot(botRes.data);
      setStats(botRes.data.stats || {});
      setLeads(leadsRes.data.leads || []);
      setTotal(leadsRes.data.total || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [id, page]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh a cada 10s se bot estiver ativo
  useEffect(() => {
    if (!bot || bot.status !== 'active') return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [bot, load]);

  // Verifica status da instância
  useEffect(() => {
    if (!bot) return;
    api.get(`/evolution/status/${bot.instance_name}`)
      .then(r => setInstanceStatus(r.data?.instance?.state || r.data?.state || 'unknown'))
      .catch(() => setInstanceStatus('unknown'));
  }, [bot]);

  async function toggleStatus() {
    const next = bot.status === 'active' ? 'paused' : 'active';
    await api.patch(`/bots/${id}/status`, { status: next });
    load();
  }

  async function deleteBot() {
    if (!confirm('Deletar este bot? Isso remove todos os leads registrados.')) return;
    await api.delete(`/bots/${id}`);
    navigate('/bots');
  }

  function formatDate(str) {
    if (!str) return '—';
    const d = new Date(str.includes('T') ? str : str + 'Z');
    return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  if (loading) return (
    <div className="flex-1 flex items-center justify-center text-gray-400">Carregando...</div>
  );
  if (!bot) return (
    <div className="flex-1 flex items-center justify-center text-red-400">Bot não encontrado</div>
  );

  const replyRate = stats.welcomed > 0 ? ((stats.replied / stats.welcomed) * 100).toFixed(1) : '0.0';

  return (
    <div className="flex-1 p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <Link to="/bots" className="p-2 hover:bg-gray-800 rounded-lg transition-colors text-gray-400">
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <Bot size={22} className="text-brand-400" /> {bot.name}
            </h1>
            <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-3">
              <span>📱 {bot.instance_name}</span>
              <span>👥 {bot.group_name || bot.group_jid}</span>
              <span className={`px-2 py-0.5 rounded-full ${
                instanceStatus === 'open' ? 'bg-green-900/40 text-green-400' : 'bg-yellow-900/40 text-yellow-400'
              }`}>
                Chip: {instanceStatus === 'open' ? 'Conectado' : instanceStatus || 'Verificando...'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="p-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-400 transition-colors"
            title="Recarregar"
          >
            <RefreshCw size={16} />
          </button>
          <button
            onClick={toggleStatus}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              bot.status === 'active'
                ? 'bg-green-900/30 text-green-400 hover:bg-green-900/50'
                : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
            }`}
          >
            {bot.status === 'active' ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
            {bot.status === 'active' ? 'Ativo' : 'Pausado'}
          </button>
          <button
            onClick={deleteBot}
            className="p-2 text-red-500 hover:bg-red-900/30 rounded-lg transition-colors"
            title="Deletar bot"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-xl p-4 text-center">
          <div className="flex items-center justify-center gap-2 text-blue-400 font-bold text-3xl">
            <Users size={20} /> {stats.welcomed || 0}
          </div>
          <div className="text-xs text-gray-500 mt-1">Disparados</div>
        </div>
        <div className="bg-gray-800 rounded-xl p-4 text-center">
          <div className="flex items-center justify-center gap-2 text-green-400 font-bold text-3xl">
            <MessageCircle size={20} /> {stats.replied || 0}
          </div>
          <div className="text-xs text-gray-500 mt-1">Responderam</div>
        </div>
        <div className="bg-gray-800 rounded-xl p-4 text-center">
          <div className="flex items-center justify-center gap-2 text-yellow-400 font-bold text-3xl">
            <Activity size={20} /> {replyRate}%
          </div>
          <div className="text-xs text-gray-500 mt-1">Taxa de resposta</div>
        </div>
        <div className="bg-gray-800 rounded-xl p-4 text-center">
          <div className="flex items-center justify-center gap-2 text-red-400 font-bold text-3xl">
            <AlertTriangle size={20} /> {stats.failed || 0}
          </div>
          <div className="text-xs text-gray-500 mt-1">Falhas</div>
        </div>
      </div>

      {/* Textos configurados */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-gray-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-brand-400 mb-2 uppercase tracking-wider">Texto de Disparo</div>
          <p className="text-sm text-gray-300 whitespace-pre-wrap leading-relaxed">{bot.disparo_text}</p>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-green-400 mb-2 uppercase tracking-wider">Resposta Automática</div>
          {bot.resposta_media_path && (
            <div className="text-xs text-gray-400 mb-1">📷 Imagem anexada</div>
          )}
          {bot.resposta_text ? (
            <p className="text-sm text-gray-300 whitespace-pre-wrap leading-relaxed">{bot.resposta_text}</p>
          ) : (
            <p className="text-sm text-gray-600 italic">Sem texto de resposta configurado</p>
          )}
        </div>
      </div>

      {/* Tabela de leads */}
      <div className="bg-gray-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="font-semibold text-white flex items-center gap-2">
            <Users size={16} className="text-gray-400" />
            Leads ({total})
          </h2>
          {bot.status === 'active' && (
            <div className="flex items-center gap-1.5 text-xs text-green-400">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              Monitorando ao vivo
            </div>
          )}
        </div>

        {leads.length === 0 ? (
          <div className="p-8 text-center text-gray-500 text-sm">
            Nenhum lead ainda. Aguardando pessoas entrarem no grupo...
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-700 text-xs text-gray-500 uppercase">
                    <th className="text-left px-4 py-3">Número</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="text-left px-4 py-3">Disparo enviado</th>
                    <th className="text-left px-4 py-3">Respondeu em</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map(lead => (
                    <tr key={lead.id} className="border-b border-gray-700/50 hover:bg-gray-750 transition-colors">
                      <td className="px-4 py-3 font-mono text-gray-200">+{lead.numero}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[lead.status] || 'bg-gray-700 text-gray-400'}`}>
                          {lead.status === 'welcomed' ? 'Aguardando resposta' :
                           lead.status === 'replied' ? 'Respondeu ✓' :
                           lead.status === 'failed' ? 'Falha no envio' : lead.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400">{formatDate(lead.welcomed_at)}</td>
                      <td className="px-4 py-3 text-gray-400">{formatDate(lead.replied_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginação */}
            {total > LIMIT && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-700">
                <span className="text-xs text-gray-500">
                  Mostrando {(page - 1) * LIMIT + 1}–{Math.min(page * LIMIT, total)} de {total}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-3 py-1 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 rounded text-xs text-white transition-colors"
                  >
                    ← Anterior
                  </button>
                  <button
                    onClick={() => setPage(p => p + 1)}
                    disabled={page * LIMIT >= total}
                    className="px-3 py-1 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 rounded text-xs text-white transition-colors"
                  >
                    Próxima →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
