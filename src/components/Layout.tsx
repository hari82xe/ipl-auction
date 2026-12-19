import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Gavel,
  LayoutDashboard,
  Menu,
  Play,
  Settings,
  Shield,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/auction', label: 'Auction Room', icon: Gavel },
  { to: '/teams', label: 'Teams & Squads', icon: Users },
  { to: '/match', label: 'Match Center', icon: Play },
  { to: '/tournament', label: 'Tournament', icon: Trophy },
  { to: '/orange-cap', label: 'Orange Cap', icon: Award },
  { to: '/purple-cap', label: 'Purple Cap', icon: Target },
  { to: '/stats', label: 'Leaderboards', icon: BarChart3 },
  { to: '/admin', label: 'Admin Console', icon: Shield },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Season Overview',
  '/auction': 'Auction Room',
  '/teams': 'Teams & Squads',
  '/match': 'Match Center',
  '/tournament': 'Tournament',
  '/orange-cap': 'Orange Cap',
  '/purple-cap': 'Purple Cap',
  '/stats': 'Leaderboards',
  '/admin': 'Admin Console',
};

export function Layout({ children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const currentBase = '/' + (location.pathname.split('/')[1] ?? '');
  const currentTitle =
    location.pathname.startsWith('/match/')
      ? 'Live Scorecard'
      : location.pathname.startsWith('/teams/')
        ? 'Franchise Squad'
        : ROUTE_TITLES[currentBase] ?? 'IPL ARENA';

  return (
    <div className="min-h-screen bg-[#08080C] text-[#F4F3F8] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-[#0D0D14] border-r border-[#232334] z-30">
        <div className="h-16 px-6 flex items-center border-b border-[#232334]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M16 2L28 7V16.5C28 23.8 22.7 28.4 16 30.5C9.3 28.4 4 23.8 4 16.5V7L16 2Z"
                fill="#181228"
                stroke="#E5B94C"
                strokeWidth="2"
              />
              <path
                d="M12 22L20 10M18 10L21.5 11.5"
                stroke="#E5B94C"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="12.5" cy="12" r="2.2" fill="#7C3AED" />
            </svg>
            <span className="font-display text-xl font-bold tracking-[0.06em] text-[#F4F3F8]">
              IPL <span className="text-[#E5B94C]">ARENA</span>
            </span>
          </button>
        </div>

        <nav className="flex-1 py-5 px-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#1A1728] text-[#E5B94C] border border-[#E5B94C]/30'
                    : 'text-[#A6A5B8] hover:text-[#F4F3F8] hover:bg-[#14141F] border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-[#232334] text-xs text-[#7D7C91] space-y-1">
          <div className="flex items-center justify-between">
            <span>Season</span>
            <span className="font-mono tabular-nums text-[#C9C8D6]">2025</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Franchises</span>
            <span className="font-mono tabular-nums text-[#C9C8D6]">10 Teams</span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] bg-[#0D0D14] border-r border-[#232334] flex flex-col h-full z-10">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#232334]">
              <span className="font-display text-lg font-bold tracking-[0.06em]">
                IPL <span className="text-[#E5B94C]">ARENA</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="p-2 text-[#A6A5B8] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1A1728] text-[#E5B94C] border border-[#E5B94C]/30'
                        : 'text-[#A6A5B8] hover:text-[#F4F3F8] hover:bg-[#14141F] border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-[#08080C]/90 backdrop-blur-md border-b border-[#232334] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#A6A5B8] hover:text-white cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline text-[#7D7C91]">IPL ARENA</span>
              <span className="hidden sm:inline text-[#3F3E56]" aria-hidden="true">/</span>
              <span className="font-medium text-[#F4F3F8] truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/auction')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#E5B94C] text-[#0B0A08] hover:bg-[#F0C860] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {location.pathname === '/auction' ? 'Auction Active' : 'Open Auction'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              aria-label="Admin Console"
              className="p-2 rounded-lg border border-[#232334] text-[#A6A5B8] hover:text-[#F4F3F8] hover:border-[#3A3A54] transition-colors shrink-0 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
