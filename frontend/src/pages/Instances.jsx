import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Wifi, WifiOff, Loader } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

const EMPTY = { name: '', base_url: '', api_key: '', instance_name: '' };

export default function Instances() {
  const [instances, setInstances] = useState([]);
  const [modal, setModal] = useState(null); // null | 'new' | instance
  const [form, setForm] = useState(EMPTY);
  const [testing, setTesting] = useState({});
  const [states, setStates] = useState({});

  const load = () => api.get('/instances').then(r => setInstances(r.data));

  useEffect(() => { load(); }, []);

  function openNew() { setForm(EMPTY); setModal('new'); }
  function openEdit(inst) { setForm(inst); setModal(inst); }

  async function save() {
    if (modal === 'new') {
      await api.post('/instances', form);
      toast.success('Instância criada');
    } else {
      await api.put(`/instances/${modal.id}`, form);
      toast.success('Instância atualizada');
    }
    setModal(null);
    load();
  }

  async function del(id) {
    if (!confirm('Deletar instância?')) return;
    await api.delete(`/instances/${id}`);
    toast.success('Instância removida');
    load();
  }

  async function testConn(inst) {
    setTesting(t => ({ ...t, [inst.id]: true }));
    try {
      const { data } = await api.get(`/instances/${inst.id}/test`);
      const s = data.state?.instance?.state || data.state?.state || 'unknown';
      setStates(st => ({ ...st, [inst.id]: s }));
      toast.success(`Status: ${s}`);
    } catch {
      setStates(st => ({ ...st, [inst.id]: 'close' }));
    } finally {
      setTesting(t => ({ ...t, [inst.id]: false }));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Instâncias Evolution</h1>
        <button className="btn-primary" onClick={openNew}>
          <Plus size={16} /> Nova instância
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {instances.map(inst => (
          <div key={inst.id} className="card space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-gray-100">{inst.name}</p>
                <p className="text-xs text-gray-500 mt-0.5">{inst.instance_name}</p>
                <p className="text-xs text-gray-600 truncate max-w-[180px]">{inst.base_url}</p>
              </div>
              {states[inst.id] && <StatusBadge status={states[inst.id]} />}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                className="btn-secondary text-xs py-1.5"
                onClick={() => testConn(inst)}
                disabled={testing[inst.id]}
              >
                {testing[inst.id]
                  ? <Loader size={14} className="animate-spin" />
                  : states[inst.id] === 'open' ? <Wifi size={14} /> : <WifiOff size={14} />}
                Testar
              </button>
              <button className="btn-secondary text-xs py-1.5" onClick={() => openEdit(inst)}>
                <Pencil size={14} /> Editar
              </button>
              <button className="btn-danger text-xs py-1.5" onClick={() => del(inst.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {instances.length === 0 && (
          <p className="text-gray-500 col-span-full">Nenhuma instância cadastrada.</p>
        )}
      </div>

      {modal && (
        <Modal title={modal === 'new' ? 'Nova instância' : 'Editar instância'} onClose={() => setModal(null)}>
          <div className="space-y-3">
            {[
              { label: 'Nome', key: 'name', placeholder: 'Ex: Chip Principal' },
              { label: 'URL base da Evolution', key: 'base_url', placeholder: 'http://localhost:8080' },
              { label: 'API Key Global', key: 'api_key', placeholder: 'sua-api-key' },
              { label: 'Nome da Instance', key: 'instance_name', placeholder: 'instance1' },
            ].map(f => (
              <div key={f.key}>
                <label className="label">{f.label}</label>
                <input
                  className="input"
                  placeholder={f.placeholder}
                  value={form[f.key]}
                  onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 mt-5">
            <button className="btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
            <button className="btn-primary" onClick={save}>Salvar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <h2 className="font-semibold text-lg">{title}</h2>
          <button className="text-gray-500 hover:text-gray-200" onClick={onClose}>✕</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
