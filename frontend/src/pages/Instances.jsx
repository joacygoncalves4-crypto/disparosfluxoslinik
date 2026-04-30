import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Wifi, WifiOff, Loader, Download, CheckSquare, Square } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

const EMPTY = { name: '', base_url: '', api_key: '', instance_name: '' };

export default function Instances() {
  const [instances, setInstances] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [testing, setTesting] = useState({});
  const [states, setStates] = useState({});

  // Import modal
  const [showImport, setShowImport] = useState(false);
  const [evoInstances, setEvoInstances] = useState([]);
  const [loadingEvo, setLoadingEvo] = useState(false);
  const [selected, setSelected] = useState([]);
  const [importing, setImporting] = useState(false);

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

  // ── Import from Evolution ──────────────────────────────────────────────
  async function openImport() {
    setShowImport(true);
    setSelected([]);
    setLoadingEvo(true);
    try {
      const { data } = await api.get('/evolution/instances');
      // Filtra as que já estão importadas
      const importedNames = instances.map(i => i.instance_name);
      setEvoInstances(data.map(i => ({
        ...i,
        alreadyImported: importedNames.includes(i.name),
      })));
    } catch (e) {
      toast.error('Erro ao buscar instâncias da Evolution');
      setShowImport(false);
    } finally {
      setLoadingEvo(false);
    }
  }

  function toggleSelect(name) {
    setSelected(prev =>
      prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]
    );
  }

  function selectAll() {
    const available = evoInstances.filter(i => !i.alreadyImported).map(i => i.name);
    setSelected(prev => prev.length === available.length ? [] : available);
  }

  async function doImport() {
    if (selected.length === 0) return toast.error('Selecione ao menos uma instância');
    setImporting(true);
    try {
      const { data } = await api.post('/evolution/import', { names: selected });
      toast.success(`${data.imported} instância(s) importada(s)!`);
      setShowImport(false);
      load();
    } catch (e) {
      toast.error('Erro ao importar: ' + (e.response?.data?.error || e.message));
    } finally {
      setImporting(false);
    }
  }

  const availableToImport = evoInstances.filter(i => !i.alreadyImported);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Instâncias Evolution</h1>
        <div className="flex gap-2">
          <button
            className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-600 text-white rounded-lg text-sm font-medium transition-colors"
            onClick={openImport}
          >
            <Download size={16} /> Importar da Evolution
          </button>
          <button className="btn-primary" onClick={openNew}>
            <Plus size={16} /> Nova manual
          </button>
        </div>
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
          <div className="col-span-full text-center py-16 text-gray-500">
            <Download size={40} className="mx-auto mb-3 opacity-30" />
            <p>Nenhuma instância ainda.</p>
            <button onClick={openImport} className="mt-3 text-green-400 hover:text-green-300 text-sm">
              Importar da Evolution →
            </button>
          </div>
        )}
      </div>

      {/* ── Modal edição/criação manual ── */}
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

      {/* ── Modal importar da Evolution ── */}
      {showImport && (
        <Modal title="Importar instâncias da Evolution" onClose={() => setShowImport(false)}>
          {loadingEvo ? (
            <div className="flex items-center justify-center py-10 text-gray-400">
              <Loader size={24} className="animate-spin mr-3" /> Buscando instâncias...
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-gray-400">
                Selecione as instâncias que quer usar nas campanhas e bots.
              </p>

              {availableToImport.length > 0 && (
                <button
                  onClick={selectAll}
                  className="flex items-center gap-2 text-xs text-brand-400 hover:text-brand-300"
                >
                  {selected.length === availableToImport.length
                    ? <CheckSquare size={14} /> : <Square size={14} />}
                  {selected.length === availableToImport.length ? 'Desmarcar todas' : 'Selecionar todas'}
                </button>
              )}

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {evoInstances.map(inst => (
                  <div
                    key={inst.name}
                    onClick={() => !inst.alreadyImported && toggleSelect(inst.name)}
                    className={`flex items-center gap-3 p-3 rounded-lg border-2 transition-colors ${
                      inst.alreadyImported
                        ? 'border-gray-700 bg-gray-800 opacity-50 cursor-not-allowed'
                        : selected.includes(inst.name)
                          ? 'border-brand-500 bg-brand-900/30 cursor-pointer'
                          : 'border-gray-700 hover:border-gray-500 bg-gray-800 cursor-pointer'
                    }`}
                  >
                    {inst.alreadyImported ? (
                      <CheckSquare size={18} className="text-green-500 shrink-0" />
                    ) : selected.includes(inst.name) ? (
                      <CheckSquare size={18} className="text-brand-400 shrink-0" />
                    ) : (
                      <Square size={18} className="text-gray-500 shrink-0" />
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white text-sm">{inst.name}</span>
                        {inst.alreadyImported && (
                          <span className="text-xs bg-green-900/40 text-green-400 px-1.5 py-0.5 rounded">
                            já importada
                          </span>
                        )}
                      </div>
                      {inst.phone && <div className="text-xs text-gray-400">+{inst.phone}</div>}
                      {inst.profileName && <div className="text-xs text-gray-500">{inst.profileName}</div>}
                    </div>

                    <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                      inst.status === 'open'
                        ? 'bg-green-900/50 text-green-400'
                        : 'bg-red-900/50 text-red-400'
                    }`}>
                      {inst.status === 'open' ? '● Conectado' : '● Desconectado'}
                    </span>
                  </div>
                ))}

                {evoInstances.length === 0 && (
                  <p className="text-gray-500 text-sm text-center py-6">
                    Nenhuma instância encontrada na Evolution API.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 mt-5">
                <button className="btn-secondary" onClick={() => setShowImport(false)}>Cancelar</button>
                <button
                  className="btn-primary"
                  onClick={doImport}
                  disabled={importing || selected.length === 0}
                >
                  {importing
                    ? <><Loader size={14} className="animate-spin" /> Importando...</>
                    : `Importar ${selected.length > 0 ? `(${selected.length})` : ''}`}
                </button>
              </div>
            </div>
          )}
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
