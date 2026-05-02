import { NavLink, Outlet } from 'react-router-dom';
import { SearchTrigger } from './Search';

const navItems = [
  { to: '/', label: 'Přehled' },
  { to: '/clients', label: 'Klienti' },
  { to: '/cases', label: 'Případy' },
  { to: '/templates', label: 'Šablony podkladů' },
  { to: '/bulk-create', label: 'Hromadné vytváření' },
  { to: '/stats', label: 'Statistiky' },
  { to: '/settings', label: 'Nastavení' },
];

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center gap-8 shadow-sm no-print">
        <span className="font-semibold text-gray-900 text-lg tracking-tight">
          FormSync
        </span>
        <nav className="flex gap-1 flex-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-gray-100 text-gray-900'
                    : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <SearchTrigger />
      </header>
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        <Outlet />
      </main>
    </div>
  );
}
