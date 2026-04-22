const variants = {
  // campanha
  draft:      'bg-gray-700 text-gray-300',
  active:     'bg-brand-600 text-white',
  paused:     'bg-yellow-600 text-white',
  cancelled:  'bg-red-700 text-white',
  finished:   'bg-blue-700 text-white',
  // lead
  pending:    'bg-gray-700 text-gray-300',
  sending:    'bg-yellow-500 text-black',
  sent:       'bg-brand-600 text-white',
  failed:     'bg-red-700 text-white',
  replied:    'bg-blue-600 text-white',
  reply_sent: 'bg-purple-600 text-white',
  // instância
  open:       'bg-brand-600 text-white',
  close:      'bg-red-700 text-white',
  connecting: 'bg-yellow-500 text-black',
};

const labels = {
  draft: 'Rascunho', active: 'Ativa', paused: 'Pausada',
  cancelled: 'Cancelada', finished: 'Concluída',
  pending: 'Aguardando', sending: 'Enviando', sent: 'Enviado',
  failed: 'Falhou', replied: 'Respondeu', reply_sent: 'Respondido',
  open: 'Conectada', close: 'Desconectada', connecting: 'Conectando',
};

export default function StatusBadge({ status }) {
  const cls = variants[status] || 'bg-gray-700 text-gray-300';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>
      {labels[status] || status}
    </span>
  );
}
