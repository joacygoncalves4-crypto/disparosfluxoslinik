import { NavLink } from 'react-router-dom';
import { MessageSquare, Smartphone, Settings, Zap, Bot } from 'lucide-react';

const links = [
  { to: '/campaigns', icon: MessageSquare, label: 'Campanhas' },
  { to: '/bots', icon: Bot, label: 'Bots de Grupo' },
  { to: '/instances', icon: Smartphone, label: 'Instâncias' },
  { to: '/settings', icon: Settings, label: 'Configurações' },
];

export default function Sidebar() {
  return (
    <aside className="w-56 bg-gray-900 border-r border-gray-800 flex flex-col shrink-0">
      <div className="p-5 border-b border-gray-800 flex items-center gap-2">
        <Zap size={22} className="text-brand-500" />
        <span className="font-bold text-lg">WA Disparo</span>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-600 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-gray-100'
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 text-xs text-gray-600 border-t border-gray-800">
        Evolution API v2
      </div>
    </aside>
  );
}
