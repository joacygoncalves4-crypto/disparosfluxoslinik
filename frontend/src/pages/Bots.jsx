import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { Bot, Plus, Trash2, ToggleLeft, ToggleRight, Users, MessageCircle } from 'lucide-react';

export default function Bots() {
  const [bots, setBots] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const { data } = await api.get('/bots');
      setBots(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function toggleStatus(bot) {
    const next = bot.status === 'active' ? 'paused' : 'active';
    await api.patch(`/bots/${bot.id}/status`, { status: next });
    load();
  }

  async function deleteBot(bot) {
    if (!confirm(`Deletar o bot "${bot.name}"? Isso apaga todos os leads registrados.`)) return;
    await api.delete(`/bots/${bot.id}`);
    load();
  }

  if (loading) return (
    <div className="flex-1 flex items-center justify-center text-gray-400">Carregando bots...</div>
  );

  return (
    <div className="flex-1 p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bot size={26} className="text-brand-400" /> Bots de Grupo
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Boas-vindas automáticas para quem entra no grupo + resposta após 1ª mensagem
          </p>
        </div>
        <Link
          to="/bots/new"
          className="flex items-center gap-2 bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus size={16} /> Novo Bot
        </Link>
      </div>

      {/* Lista */}
      {bots.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-500">
          <Bot size={48} className="mb-4 opacity-30" />
          <p className="text-lg">Nenhum bot criado ainda</p>
          <Link to="/bots/new" className="mt-4 text-brand-400 hover:text-brand-300 text-sm">
            Criar primeiro bot →
          </Link>
        </div>
      ) : (
        <div className="grid gap-4">
          {bots.map(bot => (
            <div key={bot.id} className="bg-gray-800 rounded-xl p-5 flex items-center gap-4 hover:bg-gray-750 transition-colors">
              {/* Status indicator */}
              <div className={`w-3 h-3 rounded-full shrink-0 ${bot.status === 'active' ? 'bg-green-400 animate-pulse' : 'bg-gray-600'}`} />

              {/* Info */}
              <div className="flex-1 min-w-0">
                <Link to={`/bots/${bot.id}`} className="font-semibold text-white hover:text-brand-400 transition-colors">
                  {bot.name}
                </Link>
                <div className="text-xs text-gray-400 mt-0.5 truncate">
                  📱 {bot.instance_name} &nbsp;·&nbsp; 👥 {bot.group_name || bot.group_jid}
                </div>
                <div className="text-xs text-gray-500 mt-1 truncate italic">
                  Disparo: "{bot.disparo_text?.slice(0, 60)}{bot.disparo_text?.length > 60 ? '...' : ''}"
                </div>
              </div>

              {/* Stats */}
              <div className="flex gap-5 shrink-0">
                <div className="text-center">
                  <div className="flex items-center gap-1 text-blue-400 font-bold text-lg">
                    <Users size={14} /> {bot.stats?.welcomed || 0}
                  </div>
                  <div className="text-xs text-gray-500">Disparados</div>
                </div>
                <div className="text-center">
                  <div className="flex items-center gap-1 text-green-400 font-bold text-lg">
                    <MessageCircle size={14} /> {bot.stats?.replied || 0}
                  </div>
                  <div className="text-xs text-gray-500">Responderam</div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => toggleStatus(bot)}
                  title={bot.status === 'active' ? 'Pausar' : 'Ativar'}
                  className={`p-2 rounded-lg transition-colors ${
                    bot.status === 'active'
                      ? 'text-green-400 hover:bg-green-900/30'
                      : 'text-gray-500 hover:bg-gray-700'
                  }`}
                >
                  {bot.status === 'active' ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
                </button>
                <Link
                  to={`/bots/${bot.id}`}
                  className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs text-gray-200 transition-colors"
                >
                  Detalhes
                </Link>
                <button
                  onClick={() => deleteBot(bot)}
                  className="p-2 text-red-500 hover:bg-red-900/30 rounded-lg transition-colors"
                  title="Deletar bot"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
