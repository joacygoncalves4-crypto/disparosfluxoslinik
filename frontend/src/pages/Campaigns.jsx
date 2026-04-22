import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, ChevronRight, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState([]);
  const nav = useNavigate();

  const load = () => api.get('/campaigns').then(r => setCampaigns(r.data));
  useEffect(() => { load(); }, []);

  async function del(e, id) {
    e.stopPropagation();
    if (!confirm('Deletar campanha e todos os leads?')) return;
    await api.delete(`/campaigns/${id}`);
    toast.success('Campanha removida');
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Campanhas</h1>
        <button className="btn-primary" onClick={() => nav('/campaigns/new')}>
          <Plus size={16} /> Nova campanha
        </button>
      </div>

      <div className="space-y-3">
        {campaigns.map(c => {
          const s = c.stats || {};
          const pct = s.total > 0 ? Math.round(((s.sent || 0) + (s.reply_sent || 0)) / s.total * 100) : 0;
          return (
            <div
              key={c.id}
              className="card flex items-center gap-4 cursor-pointer hover:border-gray-600 transition-colors"
              onClick={() => nav(`/campaigns/${c.id}`)}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-semibold truncate">{c.name}</p>
                  <StatusBadge status={c.status} />
                </div>
                <div className="flex items-center gap-4 text-xs text-gray-500">
                  <span>{s.total || 0} leads</span>
                  <span>{s.sent || 0} enviados</span>
                  <span>{s.replied || 0} responderam</span>
                  <span>{s.failed || 0} falhas</span>
                </div>
                {s.total > 0 && (
                  <div className="mt-2 h-1.5 bg-gray-800 rounded-full w-64 max-w-full">
                    <div
                      className="h-full bg-brand-600 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  className="btn-danger text-xs py-1"
                  onClick={e => del(e, c.id)}
                >
                  <Trash2 size={13} />
                </button>
                <ChevronRight size={18} className="text-gray-600" />
              </div>
            </div>
          );
        })}
        {campaigns.length === 0 && (
          <p className="text-gray-500">Nenhuma campanha criada ainda.</p>
        )}
      </div>
    </div>
  );
}
