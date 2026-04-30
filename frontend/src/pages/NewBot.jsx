import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { Bot, ChevronRight, ChevronLeft, Smartphone, Users, MessageSquare, ImagePlus, CheckCircle } from 'lucide-react';

const STEPS = ['Instância', 'Grupo', 'Disparo', 'Resposta', 'Confirmar'];

export default function NewBot() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Step 0 — instância
  const [instances, setInstances] = useState([]);
  const [loadingInst, setLoadingInst] = useState(false);
  const [selectedInstance, setSelectedInstance] = useState('');

  // Step 1 — grupo
  const [groups, setGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null); // { jid, name }

  // Step 2 — disparo
  const [botName, setBotName] = useState('');
  const [disparoText, setDisparoText] = useState('Oi, tudo bem? 👋\n\nVi que você acabou de entrar no grupo! Responde aqui pra eu te mandar uma informação importante 🔥');

  // Step 3 — resposta
  const [respostaText, setRespostaText] = useState('');
  const [respostaMedia, setRespostaMedia] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');

  // Carrega instâncias
  useEffect(() => {
    setLoadingInst(true);
    api.get('/evolution/instances')
      .then(r => setInstances(r.data))
      .catch(() => {})
      .finally(() => setLoadingInst(false));
  }, []);

  // Carrega grupos quando instância muda
  useEffect(() => {
    if (!selectedInstance) return;
    setLoadingGroups(true);
    setGroups([]);
    setSelectedGroup(null);
    api.get(`/evolution/groups/${selectedInstance}`)
      .then(r => setGroups(r.data))
      .catch(() => {})
      .finally(() => setLoadingGroups(false));
  }, [selectedInstance]);

  function handleMediaChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    setRespostaMedia(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit() {
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', botName || `Bot - ${selectedGroup?.name}`);
      fd.append('instance_name', selectedInstance);
      fd.append('group_jid', selectedGroup.jid);
      fd.append('group_name', selectedGroup.name);
      fd.append('disparo_text', disparoText);
      fd.append('resposta_text', respostaText);
      if (respostaMedia) fd.append('resposta_media', respostaMedia);

      await api.post('/bots', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      navigate('/bots');
    } catch (e) {
      alert('Erro ao criar bot: ' + (e.response?.data?.error || e.message));
    } finally {
      setSaving(false);
    }
  }

  function canNext() {
    if (step === 0) return !!selectedInstance;
    if (step === 1) return !!selectedGroup;
    if (step === 2) return disparoText.trim().length > 0;
    if (step === 3) return respostaText.trim().length > 0 || respostaMedia;
    return true;
  }

  return (
    <div className="flex-1 p-6 max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Bot size={26} className="text-brand-400" /> Novo Bot de Grupo
        </h1>
        <p className="text-gray-400 text-sm mt-1">Configure em 5 passos rápidos</p>
      </div>

      {/* Progress */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((label, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold transition-colors ${
              i < step ? 'bg-green-500 text-white' :
              i === step ? 'bg-brand-600 text-white' :
              'bg-gray-700 text-gray-500'
            }`}>
              {i < step ? <CheckCircle size={16} /> : i + 1}
            </div>
            <span className={`text-xs hidden sm:block ${i === step ? 'text-white' : 'text-gray-500'}`}>{label}</span>
            {i < STEPS.length - 1 && <div className={`h-px w-6 ${i < step ? 'bg-green-500' : 'bg-gray-700'}`} />}
          </div>
        ))}
      </div>

      {/* Step content */}
      <div className="bg-gray-800 rounded-xl p-6 min-h-[280px]">

        {/* STEP 0 — Instância */}
        {step === 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-400 font-semibold mb-4">
              <Smartphone size={18} /> Selecione a instância (chip WhatsApp)
            </div>
            {loadingInst ? (
              <div className="text-gray-400 text-sm">Carregando instâncias...</div>
            ) : instances.length === 0 ? (
              <div className="text-gray-500 text-sm">Nenhuma instância encontrada. Verifique a Evolution API.</div>
            ) : (
              <div className="grid gap-2">
                {instances.map(inst => (
                  <button
                    key={inst.name}
                    onClick={() => setSelectedInstance(inst.name)}
                    className={`w-full text-left p-4 rounded-lg border-2 transition-colors ${
                      selectedInstance === inst.name
                        ? 'border-brand-500 bg-brand-900/30'
                        : 'border-gray-700 hover:border-gray-600 bg-gray-750'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-white">{inst.name}</div>
                        {inst.phone && <div className="text-xs text-gray-400">+{inst.phone}</div>}
                        {inst.profileName && <div className="text-xs text-gray-500">{inst.profileName}</div>}
                      </div>
                      <span className={`text-xs px-2 py-1 rounded-full ${
                        inst.status === 'open' ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'
                      }`}>
                        {inst.status === 'open' ? 'Conectado' : inst.status}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 1 — Grupo */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-400 font-semibold mb-4">
              <Users size={18} /> Selecione o grupo para monitorar
            </div>
            <div className="text-xs text-gray-500 mb-2">Instância: <span className="text-gray-300">{selectedInstance}</span></div>
            {loadingGroups ? (
              <div className="text-gray-400 text-sm">Carregando grupos...</div>
            ) : groups.length === 0 ? (
              <div className="text-gray-500 text-sm">Nenhum grupo encontrado nessa instância.</div>
            ) : (
              <div className="grid gap-2 max-h-64 overflow-y-auto pr-1">
                {groups.map(g => (
                  <button
                    key={g.jid}
                    onClick={() => setSelectedGroup(g)}
                    className={`w-full text-left p-3 rounded-lg border-2 transition-colors ${
                      selectedGroup?.jid === g.jid
                        ? 'border-brand-500 bg-brand-900/30'
                        : 'border-gray-700 hover:border-gray-600'
                    }`}
                  >
                    <div className="font-medium text-white text-sm">{g.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{g.jid} {g.size > 0 && `· ${g.size} membros`}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 2 — Disparo (atenção) */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-400 font-semibold mb-2">
              <MessageSquare size={18} /> Mensagem de atenção (disparo)
            </div>
            <p className="text-xs text-gray-400">
              Enviada em <strong>privado</strong> assim que alguém entra no grupo. Objetivo: chamar atenção e fazer o lead responder.
            </p>

            <div>
              <label className="block text-sm text-gray-300 mb-1">Nome do bot</label>
              <input
                type="text"
                value={botName}
                onChange={e => setBotName(e.target.value)}
                placeholder={`Bot - ${selectedGroup?.name || 'Grupo'}`}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-sm text-gray-300 mb-1">Texto do disparo <span className="text-red-400">*</span></label>
              <textarea
                value={disparoText}
                onChange={e => setDisparoText(e.target.value)}
                rows={5}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 resize-none"
                placeholder="Oi, tudo bem? 👋 Vi que você acabou de entrar no grupo..."
              />
              <div className="text-xs text-gray-500 mt-1">{disparoText.length} caracteres</div>
            </div>
          </div>
        )}

        {/* STEP 3 — Resposta */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-brand-400 font-semibold mb-2">
              <ImagePlus size={18} /> Resposta automática (após 1ª mensagem do lead)
            </div>
            <p className="text-xs text-gray-400">
              Enviada <strong>uma única vez</strong> quando o lead responder ao disparo. Após isso o bot ignora qualquer outra mensagem desse lead.
            </p>

            <div>
              <label className="block text-sm text-gray-300 mb-1">Imagem (opcional)</label>
              <label className="flex items-center gap-3 cursor-pointer border-2 border-dashed border-gray-600 hover:border-brand-500 rounded-lg p-4 transition-colors">
                <ImagePlus size={20} className="text-gray-400" />
                <span className="text-sm text-gray-400">
                  {respostaMedia ? respostaMedia.name : 'Clique para selecionar imagem (JPG, PNG, GIF, WebP)'}
                </span>
                <input type="file" accept="image/*" className="hidden" onChange={handleMediaChange} />
              </label>
              {previewUrl && (
                <img src={previewUrl} alt="preview" className="mt-2 rounded-lg max-h-32 object-cover" />
              )}
            </div>

            <div>
              <label className="block text-sm text-gray-300 mb-1">
                Texto da resposta {!respostaMedia && <span className="text-red-400">*</span>}
              </label>
              <textarea
                value={respostaText}
                onChange={e => setRespostaText(e.target.value)}
                rows={4}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 resize-none"
                placeholder="Aqui está o link que eu mencionei: https://..."
              />
            </div>
          </div>
        )}

        {/* STEP 4 — Confirmar */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-green-400 font-semibold mb-4">
              <CheckCircle size={18} /> Confirmar e ativar bot
            </div>
            <div className="grid gap-3 text-sm">
              <div className="flex gap-3">
                <span className="text-gray-400 w-28 shrink-0">Nome:</span>
                <span className="text-white font-medium">{botName || `Bot - ${selectedGroup?.name}`}</span>
              </div>
              <div className="flex gap-3">
                <span className="text-gray-400 w-28 shrink-0">Instância:</span>
                <span className="text-white">{selectedInstance}</span>
              </div>
              <div className="flex gap-3">
                <span className="text-gray-400 w-28 shrink-0">Grupo:</span>
                <span className="text-white">{selectedGroup?.name}</span>
              </div>
              <div className="flex gap-3">
                <span className="text-gray-400 w-28 shrink-0">Disparo:</span>
                <span className="text-gray-300 italic line-clamp-2">"{disparoText.slice(0, 80)}..."</span>
              </div>
              <div className="flex gap-3">
                <span className="text-gray-400 w-28 shrink-0">Resposta:</span>
                <span className="text-gray-300">
                  {respostaMedia ? `📷 Imagem + texto` : `📝 Só texto`}
                </span>
              </div>
            </div>
            <div className="mt-4 p-3 bg-green-900/20 border border-green-800/50 rounded-lg text-xs text-green-400">
              ✅ O bot será ativado imediatamente e o webhook configurado na instância automaticamente.
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between mt-6">
        <button
          onClick={() => step === 0 ? navigate('/bots') : setStep(s => s - 1)}
          className="flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm transition-colors"
        >
          <ChevronLeft size={16} /> {step === 0 ? 'Cancelar' : 'Voltar'}
        </button>

        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep(s => s + 1)}
            disabled={!canNext()}
            className="flex items-center gap-2 px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            Próximo <ChevronRight size={16} />
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2 bg-green-600 hover:bg-green-500 disabled:bg-gray-700 text-white rounded-lg text-sm font-bold transition-colors"
          >
            {saving ? 'Criando...' : '🚀 Ativar Bot'}
          </button>
        )}
      </div>
    </div>
  );
}
