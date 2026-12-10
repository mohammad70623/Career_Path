import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  GitBranch,
  ShieldCheck,
  Milestone,
  Send,
  MessagesSquare,
  Radar,
  Settings,
  LogOut,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    end: true
  },
  {
    to: '/my-cv',
    label: 'My CV',
    icon: FileText
  },
  {
    to: '/career-paths',
    label: 'Career Paths',
    icon: GitBranch
  },
  {
    to: '/jobs',
    label: 'Live Jobs & ML Guard',
    icon: ShieldCheck
  },
  {
    to: '/skill-gap',
    label: 'Skill Gap & Roadmap',
    icon: Milestone
  },
  {
    to: '/applications',
    label: 'Applications',
    icon: Send
  },
  {
    to: '/interview',
    label: 'Mock Interview',
    icon: MessagesSquare
  },
  {
    to: '/radar-progress',
    label: 'Radar & Progress',
    icon: Radar
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: Settings
  }
];

export const Sidebar = () => {
  const navigate = useNavigate();
  const { user, hasTrustedDeviceSession, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const navItems = NAV_ITEMS.map((item) =>
    item.to === '/' && isAdmin ? { ...item, label: 'Admin Dashboard' } : item
  );

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="w-64 h-screen sticky top-0 flex flex-col justify-between bg-base-200 border-r border-base-300 select-none z-20">
      {/* Top Header / Branding */}
      <div className="flex flex-col min-h-0">
        <div className="h-20 flex items-center px-6 border-b border-base-300 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary text-primary-content flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5 text-accent" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-lg tracking-tight text-primary">
                  NextJob
                </span>
                <span className="badge badge-xs bg-primary/10 text-primary border-none font-semibold px-1.5 py-0.5 rounded">
                  PRO
                </span>
              </div>
              <p className="text-[11px] font-medium text-base-content/50 uppercase tracking-wider">
                AI Career Intelligence
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-primary text-primary-content shadow-xs'
                      : 'text-base-content/70 hover:text-base-content hover:bg-base-300/50'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isActive ? 'text-primary-content' : 'text-base-content/60'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Authenticated User Card & Logout */}
      <div className="p-4 border-t border-base-300 bg-base-200 space-y-3 shrink-0">
        {user && (
          <div className="rounded-xl border border-base-300 bg-base-100 p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent">
                <ShieldCheck className="w-3.5 h-3.5" />
                {hasTrustedDeviceSession ? 'Trusted 7d Session' : 'Verified Session'}
              </span>
              {isAdmin && (
                <span className="badge badge-xs bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold tracking-wider px-1.5 py-2">
                  ADMIN
                </span>
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-bold text-primary truncate">
                {user.fullName || 'Candidate'}
              </p>
              <p className="text-[11px] text-base-content/55 truncate">
                {user.email}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-xs btn-outline border-base-300 hover:bg-base-200 hover:text-primary w-full rounded-lg gap-1.5 font-semibold"
            >
              <LogOut className="w-3 h-3" />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
