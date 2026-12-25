import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate } from 'animejs';
import { ArrowRight, Menu, X, Zap } from 'lucide-react';
import { prefersReducedMotion } from '../../lib/gpuTier';

export interface CinematicNavbarProps {
  activeSection: 'home' | 'live' | 'features' | 'what-if';
  onEnterKrikbuzz: () => void;
  onNavigateSection: (section: 'home' | 'live' | 'features') => void;
  isAuthenticated: boolean;
}

const NAV_LINKS: Array<{
  id: 'home' | 'live' | 'features' | 'what-if';
  label: string;
  to?: string;
}> = [
  { id: 'home', label: 'Home' },
  { id: 'live', label: 'Live Match' },
  { id: 'features', label: 'Features' },
  { id: 'what-if', label: 'What-If Lab', to: '/what-if' },
];

export function CinematicNavbar({
  activeSection,
  onEnterKrikbuzz,
  onNavigateSection,
  isAuthenticated,
}: CinematicNavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const logoRef = useRef<HTMLDivElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    if (drawerRef.current && !prefersReducedMotion()) {
      animate(drawerRef.current, {
        opacity: [0, 1],
        translateY: [-14, 0],
        duration: 280,
        ease: 'outCubic',
      });
    }
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const pulseLogo = () => {
    if (!logoRef.current || prefersReducedMotion()) return;
    animate(logoRef.current, {
      rotate: [0, -10, 8, 0],
      scale: [1, 1.08, 1],
      duration: 460,
      ease: 'outBack',
    });
  };

  const hoverCta = (entering: boolean) => {
    if (!ctaRef.current || prefersReducedMotion()) return;
    animate(ctaRef.current, {
      scale: entering ? 1.04 : 1,
      duration: 220,
      ease: 'outQuad',
    });
  };

  const handleNavClick = (item: (typeof NAV_LINKS)[number]) => {
    setMobileOpen(false);
    if (item.id !== 'what-if') {
      onNavigateSection(item.id);
    }
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 safe-top ${
        scrolled || mobileOpen
          ? 'border-b border-white/10 bg-[#040812]/88 backdrop-blur-xl shadow-[0_12px_40px_-18px_rgba(0,0,0,0.85)]'
          : 'border-b border-transparent bg-gradient-to-b from-[#040812]/75 to-transparent'
      }`}
    >
      <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-[1520px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          to="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateSection('home');
            setMobileOpen(false);
          }}
          onMouseEnter={pulseLogo}
          className="flex min-h-[44px] items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-xl"
        >
          <div
            ref={logoRef}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 via-teal-400 to-cyan-400 text-stadium-950 shadow-[0_0_22px_-4px_rgba(16,185,129,0.65)]"
          >
            <Zap className="h-4.5 w-4.5 fill-current" />
          </div>
          <div className="leading-none">
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white">
              KRIK<span className="text-emerald-400">BUZZ</span>
              <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">LIVE</span>
            </span>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav aria-label="Primary homepage navigation" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            const commonCls = `relative py-2 text-xs font-semibold uppercase tracking-[0.14em] transition-colors whitespace-nowrap ${
              isActive ? 'text-white' : 'text-slate-300 hover:text-emerald-300'
            }`;
            const underline = (
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 -bottom-0.5 h-[2px] origin-left rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-transform duration-300 ${
                  isActive ? 'scale-x-100 shadow-[0_0_12px_rgba(52,211,153,0.75)]' : 'scale-x-0'
                }`}
              />
            );
            return item.to ? (
              <Link key={item.id} to={item.to} className={commonCls}>
                {item.label}
                {underline}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item)}
                className={commonCls}
              >
                {item.label}
                {underline}
              </button>
            );
          })}
        </nav>

        {/* Right CTA + Mobile Menu Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            ref={ctaRef}
            type="button"
            onClick={onEnterKrikbuzz}
            onMouseEnter={() => hoverCta(true)}
            onMouseLeave={() => hoverCta(false)}
            className="hidden sm:inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-300/60 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-4 lg:px-5 py-2 text-xs font-extrabold uppercase tracking-[0.1em] text-stadium-950 shadow-[0_0_26px_-6px_rgba(16,185,129,0.75)] transition-shadow hover:shadow-[0_0_34px_-4px_rgba(34,211,238,0.7)]"
          >
            <span>ENTER KRIKBUZZ</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition hover:border-emerald-400/50 hover:text-emerald-300"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Animated Mobile Drawer */}
      {mobileOpen && (
        <div
          ref={drawerRef}
          className="md:hidden border-t border-white/10 bg-[#050b18]/96 px-4 pb-5 pt-3 space-y-2 backdrop-blur-xl"
        >
          {NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            const cls = `flex min-h-[46px] w-full items-center justify-between rounded-xl px-4 text-sm font-semibold transition ${
              isActive
                ? 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                : 'text-slate-200 hover:bg-white/5'
            }`;
            return item.to ? (
              <Link key={item.id} to={item.to} onClick={() => setMobileOpen(false)} className={cls}>
                <span>{item.label}</span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            ) : (
              <button key={item.id} type="button" onClick={() => handleNavClick(item)} className={cls}>
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onEnterKrikbuzz();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-5 text-xs font-extrabold uppercase tracking-[0.12em] text-stadium-950 shadow-[0_0_24px_-6px_rgba(16,185,129,0.75)]"
            >
              <span>ENTER KRIKBUZZ</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            {!isAuthenticated && (
              <p className="mt-2 text-center text-[11px] text-slate-400">
                Redirects cleanly through sign-in and lands straight in the stadium.
              </p>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
