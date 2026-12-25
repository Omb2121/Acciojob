import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap';
import {
  Activity,
  Bot,
  FlaskConical,
  Home,
  Layers,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Shield,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { ConnectionBadge, ReconnectBanner } from './StatusStates';
import { AnimatedNumber, LiveBeacon } from './BroadcastMotion';

const NAV_ITEMS = [
  { to: '/centre', label: 'Centre', icon: Home, end: true },
  { to: '/live', label: 'Live', icon: Activity },
  { to: '/predictions', label: 'Predict', icon: Trophy },
  { to: '/chat', label: 'Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask AI', icon: Bot },
  { to: '/what-if', label: 'What-If', icon: FlaskConical },
  { to: '/stream', label: 'Stream', icon: Layers },
];

// Mobile bottom bar: exact 5 core items + More menu containing What-If, Stream & Admin
const MOBILE_PRIMARY = [
  { to: '/centre', label: 'Centre', icon: Home, end: true },
  { to: '/live', label: 'Live', icon: Activity },
  { to: '/predictions', label: 'Predict', icon: Trophy },
  { to: '/chat', label: 'Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask AI', icon: Bot },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { match, wsStatus, wsMeta, lastSeq, reconnectWs } = useMatch();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const scrollBarRef = useRef<HTMLDivElement | null>(null);
  const inn = match?.activeInnings;

  // GSAP header mount choreography + GPU-only scroll progress laser bar
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-gsap="nav-brand"]', {
          x: -16,
          opacity: 0,
          duration: 0.55,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
        gsap.from('[data-gsap="nav-item"]', {
          y: -10,
          opacity: 0,
          duration: 0.45,
          stagger: 0.04,
          delay: 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        });
        if (scrollBarRef.current) {
          gsap.fromTo(
            scrollBarRef.current,
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: document.documentElement,
                start: 'top top',
                end: 'bottom bottom',
                scrub: 0.25,
                invalidateOnRefresh: true,
              },
            }
          );
        }
      });
      return () => mm.revert();
    },
    { scope: headerRef }
  );

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const isMoreActive =
    location.pathname === '/what-if' ||
    location.pathname === '/stream' ||
    location.pathname === '/admin';

  return (
    <div className="min-h-[100dvh] flex flex-col overflow-x-clip">
      {/* Keyboard skip-to-content landmark */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-emerald-500 focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-stadium-950 focus:shadow-glow"
      >
        Skip to main content
      </a>

      {/* Top sticky header (mobile compact + tablet compact nav + desktop full nav) */}
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-white/10 bg-stadium-950/90 backdrop-blur-xl safe-top">
        {/* GPU-composited scroll progress laser bar (zero React state updates) */}
        <div
          ref={scrollBarRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400"
          style={{ transform: 'scaleX(0)' }}
        />
        <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-[1520px] items-center justify-between gap-2 sm:gap-3 px-3 py-2.5 sm:px-5 lg:px-6">
          <Link data-gsap="nav-brand" to="/" className="flex items-center gap-2 shrink-0 group min-h-[44px]">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-stadium-950 shadow-glow-sm transition group-hover:scale-105">
              <Zap className="h-4 w-4 sm:h-5 sm:w-5 fill-current" />
            </div>
            <div className="leading-tight">
              <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white">
                KRIK<span className="text-emerald-400">BUZZ</span>
                <span className="ml-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 sm:hidden">LIVE</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">
                Live Stadium
              </span>
            </div>
          </Link>

          {/* Desktop horizontal navigation (1024px+) */}
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1 rounded-xl border border-white/10 bg-stadium-900/60 p-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                data-gsap="nav-item"
                className={({ isActive }) =>
                  `relative flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive ? 'text-stadium-950' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="desktop-nav-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-400 shadow-glow-sm"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `relative flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isActive ? 'text-stadium-950' : 'text-amber-300 hover:bg-amber-500/10'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="desktop-nav-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-amber-400"
                      />
                    )}
                    <Shield className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">Admin</span>
                  </>
                )}
              </NavLink>
            )}
          </nav>

          {/* Right status & auth */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:block">
              <ConnectionBadge status={wsStatus} lastSeq={lastSeq} onReconnect={reconnectWs} />
            </div>
            <div
              className="sm:hidden inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-200"
              role="status"
              aria-label={`Live feed status: ${wsStatus}`}
            >
              <LiveBeacon
                tone={
                  wsStatus === 'live'
                    ? 'emerald'
                    : wsStatus === 'replaying'
                    ? 'sky'
                    : wsStatus === 'offline'
                    ? 'rose'
                    : 'amber'
                }
                active={wsStatus !== 'offline'}
                size="xs"
              />
              <span className="uppercase">{wsStatus === 'live' ? 'LIVE' : wsStatus === 'offline' ? 'OFF' : 'SYNC'}</span>
            </div>
            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to={user.role === 'admin' ? '/admin' : '/predictions'}
                  className="hidden md:flex min-h-[38px] items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs transition hover:border-emerald-400/40"
                >
                  <span className="font-semibold text-white max-w-[110px] truncate">{user.username}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      user.role === 'admin'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {user.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sign out"
                  className="touch-target flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:border-rose-400/40 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link to="/auth" className="btn-primary !min-h-[40px] !py-1.5 !px-3 !text-xs whitespace-nowrap">
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden min-[380px]:inline">Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Tablet compact single-row navigation (768px–1023px) */}
        <nav
          aria-label="Tablet navigation"
          className="hidden md:flex lg:hidden items-center justify-center gap-1 border-t border-white/5 bg-stadium-950/75 px-3 py-1.5 overflow-x-auto"
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-500 text-stadium-950 shadow-glow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </NavLink>
          ))}
          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap ${
                  isActive ? 'bg-amber-400 text-stadium-950' : 'text-amber-300 hover:bg-amber-500/10'
                }`
              }
            >
              <Shield className="h-3.5 w-3.5" />
              Admin
            </NavLink>
          )}
        </nav>

        {/* Live compact ticker strip */}
        {inn && location.pathname !== '/live' && (
          <Link
            to="/live"
            className="block border-t border-white/5 bg-stadium-900/90 transition hover:bg-stadium-850"
          >
            <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-[1520px] items-center justify-between gap-3 px-3 py-1.5 text-xs sm:px-5 lg:px-6">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <LiveBeacon tone={wsStatus === 'live' ? 'emerald' : 'amber'} active={wsStatus !== 'offline'} size="xs" />
                <span className="font-semibold text-white">{inn.battingTeam}</span>
                <span className="stat-mono font-bold text-emerald-300">
                  <AnimatedNumber value={inn.runs} />/<AnimatedNumber value={inn.wickets} />
                </span>
                <span className="stat-mono text-slate-400">({inn.overs})</span>
                <span className="hidden md:inline text-slate-500">•</span>
                <span className="hidden md:inline text-slate-300">
                  CRR <AnimatedNumber value={inn.runRate} decimals={2} className="stat-mono text-white" />
                </span>
                {inn.target !== null && (
                  <span className="hidden sm:inline rounded bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-300">
                    Target {inn.target}
                  </span>
                )}
              </div>
              <span className="shrink-0 text-[11px] font-medium text-emerald-400">
                Live →
              </span>
            </div>
          </Link>
        )}
      </header>

      {/* Global reconnect / offline banner */}
      <ReconnectBanner
        status={wsStatus}
        attempt={wsMeta.attempt}
        lastSeq={lastSeq}
        onReconnect={reconnectWs}
      />

      {/* Main page content (safe bottom clearance for mobile sticky bottom bar + notched devices) */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl 2xl:max-w-[1520px] flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-8 lg:pb-10 focus:outline-none min-w-0"
      >
        {children}
      </main>

      {/* Footer (tablet/desktop) */}
      <footer className="hidden md:block border-t border-white/5 bg-stadium-950/60 py-4 text-xs text-slate-400">
        <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-[1520px] flex-wrap items-center justify-between gap-2 px-5 lg:px-6">
          <span>Krikbuzz Live — Every Ball Persisted. Replayed. Simulated. Understood.</span>
          <span className="stat-mono text-slate-400">Match: demo • Ordered Replay • Immutable What-If Lab</span>
        </div>
      </footer>

      {/* Mobile sticky bottom navigation (<768px): Centre, Live, Predict, Chat, Ask AI + More */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-6 border-t border-white/10 bg-stadium-950/95 backdrop-blur-xl md:hidden safe-bottom"
      >
        {MOBILE_PRIMARY.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition ${
                isActive ? 'text-teal-300' : 'text-slate-400 hover:text-slate-200'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-top-bar"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute top-0 h-[2px] w-8 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 shadow-glow-sm"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-full px-0.5">{label}</span>
              </>
            )}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          aria-label="More navigation routes including What-If Lab"
          className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition ${
            isMoreActive || moreOpen ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {moreOpen ? <X className="h-4 w-4 shrink-0" /> : <Menu className="h-4 w-4 shrink-0" />}
          <span>More</span>
        </button>
      </nav>

      {/* Mobile slide-up More sheet (What-If Lab, Stream Observability, Admin) */}
      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              key="more-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
            />
            <motion.div
              key="more-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Additional stadium modules"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-50 rounded-2xl border border-white/15 bg-stadium-900 p-3 shadow-2xl md:hidden space-y-1.5"
            >
              <NavLink
                to="/what-if"
                className={({ isActive }) =>
                  `flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-100 hover:bg-white/5'
                  }`
                }
              >
                <FlaskConical className="h-4 w-4 text-emerald-400" />
                <div>
                  <span className="block leading-tight">What-If Lab</span>
                  <span className="block text-[10px] font-normal text-slate-400">1,000-trial Monte Carlo simulator</span>
                </div>
              </NavLink>
              <NavLink
                to="/stream"
                className={({ isActive }) =>
                  `flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-100 hover:bg-white/5'
                  }`
                }
              >
                <Layers className="h-4 w-4 text-cyan-400" />
                <div>
                  <span className="block leading-tight">Stream Observability</span>
                  <span className="block text-[10px] font-normal text-slate-400">Sequence integrity & live telemetry</span>
                </div>
              </NavLink>
              {user?.role === 'admin' && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      isActive ? 'bg-amber-500/20 text-amber-300' : 'text-amber-300 hover:bg-amber-500/10'
                    }`
                  }
                >
                  <Shield className="h-4 w-4 text-amber-400" />
                  <div>
                    <span className="block leading-tight">Admin Dashboard</span>
                    <span className="block text-[10px] font-normal text-slate-400">Simulator & account controls</span>
                  </div>
                </NavLink>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
