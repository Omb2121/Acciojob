import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import { animate } from 'animejs';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';
import {
  Activity,
  ArrowRight,
  Bot,
  Database,
  FlaskConical,
  MessageSquare,
  Radio,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { prefersReducedMotion } from '../lib/gpuTier';
import { CinematicNavbar } from '../components/home/CinematicNavbar';

const LazyHeroParticles = lazy(() => import('../components/home/HeroAtmosphereParticles'));

function ballPillClass(eventType: string) {
  if (eventType === 'wicket') return 'border-rose-400/50 bg-rose-500/20 text-rose-200';
  if (eventType === 'six') return 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200';
  if (eventType === 'four') return 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200';
  if (eventType === 'wide' || eventType === 'noball') return 'border-amber-400/45 bg-amber-500/20 text-amber-200';
  return 'border-white/15 bg-white/10 text-slate-200';
}

function ballShortText(eventType: string, totalRuns: number) {
  if (eventType === 'wicket') return 'W';
  if (eventType === 'wide') return 'WD';
  if (eventType === 'noball') return 'NB';
  return String(totalRuns);
}

const FEATURES = [
  {
    id: 'live-centre',
    kicker: '01 · REAL-TIME ARENA',
    title: 'LIVE MATCH CENTRE',
    body: 'Every persisted delivery streams over native WebSockets with monotonic sequence recovery, interactive 3D stadium camera presets, tactical blueprint pitch zones, and synchronized replay.',
    ctaLabel: 'Open Live Arena',
    ctaTo: '/live',
    accent: 'emerald',
    icon: Activity,
    image: '/stadium-hero.png',
    metrics: ['<3s Delivery Loop', 'Ordered WS Replay', '2D + 3D + Blueprint'],
  },
  {
    id: 'matchpulse',
    kicker: '02 · GROUNDED INTELLIGENCE',
    title: 'MATCHPULSE AI',
    body: 'Asynchronous Gemini commentary updates alongside every ball without blocking the live feed. Ask Krikbuzz AI computes facts strictly from MongoDB records and refuses unsupported trivia.',
    ctaLabel: 'Ask Krikbuzz AI',
    ctaTo: '/ask',
    accent: 'cyan',
    icon: Bot,
    metrics: ['MongoDB-Backed Facts', 'Voice STT + TTS', 'Refusal Guardrails'],
  },
  {
    id: 'what-if',
    kicker: '03 · SIGNATURE INNOVATION',
    title: 'WHAT-IF LAB',
    body: 'Select any completed delivery, swap its outcome to a dot, boundary, or wicket, and run 1,000 paired Monte Carlo simulations on an immutable snapshot with 3D exploded branch layers.',
    ctaLabel: 'Explore What-If Lab',
    ctaTo: '/what-if',
    accent: 'teal',
    icon: FlaskConical,
    metrics: ['1,000 × 2 Trials', 'P10–P90 Ranges', 'Live Match Immutable'],
  },
  {
    id: 'fan-stadium',
    kicker: '04 · COMMUNITY ARENA',
    title: 'FAN STADIUM',
    body: 'Lock one prediction per over across 0–5, 6–10, and 11+ run buckets for automatic 10/3 scoring and streak tracking. Celebrate in real-time fan chat protected by AI moderation and HTTP 422 blocking.',
    ctaLabel: 'Join Predictions & Chat',
    ctaTo: '/predictions',
    secondaryTo: '/chat',
    secondaryLabel: 'Fan Chat',
    accent: 'amber',
    icon: MessageSquare,
    metrics: ['Unique Over Locks', '5 msgs / 10s Limit', 'AI Safety Guard'],
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Enter the live cricket stadium',
    desc: 'Step straight into the always-running demo match backed by persistent sequenced deliveries and instant reconnect recovery.',
    icon: Radio,
  },
  {
    step: '02',
    title: 'Explore AI-powered match intelligence',
    desc: 'Read live Gemini commentary, inspect momentum and player impact, lock over predictions, and query verified match facts.',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Discover alternative match outcomes',
    desc: 'Rewrite turning-point deliveries inside What-If Lab to compare hypothetical futures against the untouched real scoreboard.',
    icon: FlaskConical,
  },
];

export function CinematicHomePage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroBgRef = useRef<HTMLImageElement | null>(null);
  const heroCtaRef = useRef<HTMLButtonElement | null>(null);
  const finalCtaRef = useRef<HTMLButtonElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const [activeSection, setActiveSection] = useState<'home' | 'live' | 'features' | 'what-if'>('home');

  const navigate = useNavigate();
  const { user } = useAuth();
  const { match, balls, wsStatus, lastSeq, loading, error } = useMatch();
  const inn = match?.activeInnings;

  // Deduplicate latest 5 deliveries cleanly by seq
  const latestDeliveries = useMemo(() => {
    const seen = new Set<number>();
    const out = [];
    for (const b of balls) {
      if (seen.has(b.seq)) continue;
      seen.add(b.seq);
      out.push(b);
      if (out.length >= 5) break;
    }
    return out;
  }, [balls]);

  // Respect authentication: send unauthenticated visitors through existing login preserving intended destination
  const handleEnterKrikbuzz = () => {
    if (user) {
      navigate('/centre');
    } else {
      navigate('/auth?next=%2Fcentre');
    }
  };

  // Smooth scrolling via Lenis, synced strictly with GSAP ticker + ScrollTrigger (disabled under reduced motion)
  useEffect(() => {
    if (prefersReducedMotion()) return;

    const lenis = new Lenis({
      duration: 1.08,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.15,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const rafFn = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(rafFn);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(rafFn);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollToSection = (section: 'home' | 'live' | 'features') => {
    setActiveSection(section);
    const id = section === 'home' ? 'hero-section' : section === 'live' ? 'live-preview' : 'features-showcase';
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: section === 'home' ? 0 : -72 });
    } else {
      target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  };

  // GSAP + ScrollTrigger choreography (hero entrance, scrubbed stadium parallax, section reveals, active nav spy)
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'transform,opacity' } });
        tl.from('[data-cine="eyebrow"]', { y: 18, opacity: 0, duration: 0.55 })
          .from('[data-cine="headline"]', { y: 34, opacity: 0, duration: 0.72, stagger: 0.1 }, '-=0.3')
          .from('[data-cine="subtitle"]', { y: 20, opacity: 0, duration: 0.58 }, '-=0.35')
          .from('[data-cine="cta"]', { y: 18, opacity: 0, scale: 0.96, duration: 0.5, stagger: 0.08 }, '-=0.28')
          .from('[data-cine="float-hud"]', { y: 22, opacity: 0, duration: 0.6, stagger: 0.1 }, '-=0.4');

        // Subtle stadium hero background parallax
        if (heroBgRef.current) {
          gsap.fromTo(
            heroBgRef.current,
            { scale: 1.06, yPercent: -2 },
            {
              scale: 1.14,
              yPercent: 10,
              ease: 'none',
              scrollTrigger: {
                trigger: '#hero-section',
                start: 'top top',
                end: 'bottom top',
                scrub: 0.5,
              },
            }
          );
        }

        // Scroll reveals for below-the-fold sections
        root.querySelectorAll<HTMLElement>('[data-cine="reveal"]').forEach((el) => {
          gsap.from(el, {
            y: 34,
            opacity: 0,
            duration: 0.7,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          });
        });

        // Subtle floating ambient card motion
        gsap.to('[data-cine="drift"]', {
          y: -8,
          duration: 3.4,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          stagger: 0.45,
        });

        // Active navbar spy triggers
        const liveEl = document.getElementById('live-preview');
        const featEl = document.getElementById('features-showcase');
        if (liveEl) {
          ScrollTrigger.create({
            trigger: liveEl,
            start: 'top 45%',
            end: 'bottom 45%',
            onEnter: () => setActiveSection('live'),
            onEnterBack: () => setActiveSection('live'),
            onLeaveBack: () => setActiveSection('home'),
          });
        }
        if (featEl) {
          ScrollTrigger.create({
            trigger: featEl,
            start: 'top 45%',
            end: 'bottom 35%',
            onEnter: () => setActiveSection('features'),
            onEnterBack: () => setActiveSection('features'),
          });
        }

        requestAnimationFrame(() => ScrollTrigger.refresh());
      });

      return () => mm.revert();
    },
    { scope: rootRef }
  );

  // Subtle Anime.js CTA micro-bounce on hover
  const animateBtn = (el: HTMLButtonElement | null, entering: boolean) => {
    if (!el || prefersReducedMotion()) return;
    animate(el, {
      scale: entering ? 1.035 : 1,
      duration: 210,
      ease: 'outQuad',
    });
  };

  return (
    <div ref={rootRef} className="min-h-[100dvh] bg-[#040812] text-slate-100 overflow-x-clip">
      <CinematicNavbar
        activeSection={activeSection}
        onEnterKrikbuzz={handleEnterKrikbuzz}
        onNavigateSection={scrollToSection}
        isAuthenticated={Boolean(user)}
      />

      <main>
        {/* ═══ 1. CINEMATIC HERO SECTION ═══ */}
        <section
          id="hero-section"
          className="relative flex min-h-[100svh] w-full items-center overflow-hidden pt-24 pb-16 sm:pt-28"
        >
          {/* Full-width night stadium background with scrubbed GSAP parallax */}
          <img
            ref={heroBgRef}
            src="/stadium-hero.png"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />

          {/* Midnight navy + emerald floodlight atmospheric grading */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_68%_22%,rgba(16,185,129,0.22),transparent_62%),radial-gradient(ellipse_55%_45%_at_18%_82%,rgba(34,211,238,0.14),transparent_65%),linear-gradient(180deg,rgba(4,8,18,0.72)_0%,rgba(4,8,18,0.58)_45%,#040812_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#040812]/94 via-[#040812]/66 to-transparent"
          />

          {/* Subtle Three.js floating stadium particles */}
          <Suspense fallback={null}>
            <LazyHeroParticles />
          </Suspense>

          {/* Hero Foreground */}
          <div className="relative z-20 mx-auto w-full max-w-7xl 2xl:max-w-[1520px] px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                <div
                  data-cine="eyebrow"
                  className="inline-flex flex-wrap items-center gap-2 rounded-full border border-emerald-400/35 bg-[#040812]/65 px-3.5 py-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300 backdrop-blur-md"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
                  <span>The Intelligent Digital Cricket Stadium</span>
                </div>

                <h1 className="font-display font-extrabold tracking-tight text-white">
                  <span
                    data-cine="headline"
                    className="block text-[clamp(2.15rem,1.25rem+3.7vw,4.55rem)] leading-[1.03]"
                  >
                    CRICKET IS MORE THAN A GAME.
                  </span>
                  <span
                    data-cine="headline"
                    className="mt-1.5 block bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-[clamp(2.1rem,1.25rem+3.6vw,4.45rem)] leading-[1.04] text-transparent drop-shadow-[0_0_32px_rgba(16,185,129,0.28)]"
                  >
                    IT&apos;S AN EXPERIENCE.
                  </span>
                </h1>

                <p
                  data-cine="subtitle"
                  className="max-w-xl text-sm sm:text-base lg:text-lg leading-relaxed text-slate-300"
                >
                  Discover live cricket, intelligent match insights and a thousand possible futures.
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
                  <button
                    ref={heroCtaRef}
                    data-cine="cta"
                    type="button"
                    onClick={handleEnterKrikbuzz}
                    onMouseEnter={() => animateBtn(heroCtaRef.current, true)}
                    onMouseLeave={() => animateBtn(heroCtaRef.current, false)}
                    className="group inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl border border-emerald-200/60 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-7 text-xs sm:text-sm font-extrabold uppercase tracking-[0.12em] text-stadium-950 shadow-[0_0_38px_-6px_rgba(16,185,129,0.85)] transition-shadow hover:shadow-[0_0_48px_-4px_rgba(34,211,238,0.75)]"
                  >
                    <span>ENTER KRIKBUZZ</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>

                  <Link
                    data-cine="cta"
                    to="/what-if"
                    className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-white/20 bg-[#050d1c]/70 px-6 text-xs sm:text-sm font-bold uppercase tracking-[0.1em] text-white backdrop-blur-md transition hover:border-cyan-400/60 hover:bg-cyan-500/12 hover:text-cyan-200"
                  >
                    <FlaskConical className="h-4 w-4 text-cyan-300" />
                    <span>EXPLORE WHAT-IF LAB</span>
                  </Link>
                </div>
              </div>

              {/* Subtle floating live telemetry chips (hidden on narrow mobile to keep hero clean & scannable) */}
              <div className="hidden lg:flex lg:col-span-4 flex-col items-end gap-4">
                <div
                  data-cine="float-hud"
                  className="w-72"
                >
                  <div
                    data-cine="drift"
                    className="rounded-2xl border border-emerald-400/25 bg-[#050c19]/75 p-4 backdrop-blur-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,0.85)]"
                  >
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${wsStatus === 'live' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                        {wsStatus === 'live' ? 'WebSocket Live' : `Stream ${wsStatus}`}
                      </span>
                      <span className="stat-mono text-slate-400">#{lastSeq}</span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-bold text-white">
                        {inn ? inn.battingTeam : 'Syncing Match'}
                      </span>
                      <span className="stat-mono text-2xl font-extrabold text-emerald-300">
                        {inn ? `${inn.runs}/${inn.wickets}` : '--/--'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-400 stat-mono">
                      <span>{inn ? `${inn.overs} overs` : 'Connecting...'}</span>
                      <span>{inn ? `CRR ${inn.runRate.toFixed(2)}` : ''}</span>
                    </div>
                  </div>
                </div>

                <div
                  data-cine="float-hud"
                  className="w-64 mr-6"
                >
                  <div
                    data-cine="drift"
                    className="rounded-2xl border border-cyan-400/25 bg-[#050c19]/75 px-4 py-3 backdrop-blur-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,0.85)]"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
                      <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                      <span>1,000-Trial Monte Carlo Engine</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Paired counterfactual branching on immutable real match history.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom scroll cue */}
          <button
            type="button"
            onClick={() => scrollToSection('live')}
            aria-label="Scroll to live match preview"
            className="absolute bottom-6 left-1/2 z-20 hidden -translate-x-1/2 sm:flex flex-col items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400 transition hover:text-emerald-300"
          >
            <span>Scroll</span>
            <span className="h-7 w-[1px] bg-gradient-to-b from-emerald-400/80 to-transparent" />
          </button>
        </section>

        {/* ═══ 2. LIVE MATCH PREVIEW (REAL BACKEND DATA ONLY) ═══ */}
        <section
          id="live-preview"
          className="relative mx-auto w-full max-w-7xl 2xl:max-w-[1520px] px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        >
          <div data-cine="reveal" className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="section-kicker text-emerald-300">Real-Time Backend Feed</span>
              <h2 className="mt-1 font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                Live Match Preview
              </h2>
            </div>
            <Link
              to="/live"
              className="inline-flex min-h-[42px] items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-emerald-300 transition hover:text-white"
            >
              <span>Full Broadcast Arena</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div
            data-cine="reveal"
            className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-[#071326]/95 via-[#06101f]/95 to-[#05211c]/65 p-5 sm:p-8 shadow-2xl"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400/80 via-cyan-400/70 to-transparent" />

            {loading && !match ? (
              <div className="py-12 text-center space-y-2">
                <div className="mx-auto h-6 w-48 rounded-lg skeleton-shimmer" />
                <p className="text-xs text-slate-400">Connecting to live backend match API...</p>
              </div>
            ) : !match || !inn ? (
              <div className="py-12 text-center space-y-3">
                <Database className="mx-auto h-8 w-8 text-slate-500" />
                <h3 className="font-display text-lg font-bold text-white">Live Match Data Unavailable</h3>
                <p className="mx-auto max-w-md text-xs sm:text-sm text-slate-400">
                  {error || 'Waiting for the backend match engine to publish deliveries. No hardcoded scores are displayed.'}
                </p>
                <Link to="/live" className="btn-secondary mt-2 inline-flex">
                  Open Live Arena
                </Link>
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-6 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-emerald-300">
                      <span className={`h-2 w-2 rounded-full ${wsStatus === 'live' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                      {match.status === 'live' ? 'LIVE' : match.status.toUpperCase()} · {wsStatus}
                    </span>
                    <span className="stat-mono text-slate-400">
                      Innings {inn.number} · Seq #{lastSeq}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-display text-xl sm:text-2xl font-bold text-white">
                      {inn.battingTeam} <span className="text-slate-500 font-medium text-base">vs</span> {inn.bowlingTeam}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-4">
                    <span className="stat-mono text-[clamp(2.6rem,2rem+2.5vw,4rem)] font-extrabold leading-none text-white">
                      {inn.runs}
                      <span className="text-emerald-400">/{inn.wickets}</span>
                    </span>
                    <div className="stat-mono space-y-0.5 text-sm">
                      <div className="text-slate-200 font-semibold">{inn.overs} Overs</div>
                      <div className="text-xs text-cyan-300">
                        CRR {inn.runRate.toFixed(2)}
                        {inn.target !== null ? ` • Target ${inn.target}` : ''}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Latest Deliveries */}
                <div className="lg:col-span-6 space-y-3 border-t border-white/10 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    <span>Latest Persisted Deliveries</span>
                    <span className="stat-mono text-emerald-300">{match.matchId}</span>
                  </div>

                  {latestDeliveries.length === 0 ? (
                    <p className="text-xs text-slate-400">Awaiting first delivery from simulator...</p>
                  ) : (
                    <div className="space-y-2">
                      {latestDeliveries.map((b) => (
                        <div
                          key={b.seq}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#040812]/65 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`stat-mono flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-bold ${ballPillClass(b.eventType)}`}
                            >
                              {ballShortText(b.eventType, b.totalRuns)}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-white">
                                Ov {b.overDisplay} · {b.striker}
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                {b.commentary || b.summaryText}
                              </div>
                            </div>
                          </div>
                          <span className="stat-mono shrink-0 text-[10px] text-slate-400">#{b.seq}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ═══ 3. FEATURE SHOWCASE (4 EDITORIAL ALTERNATING SECTIONS) ═══ */}
        <section
          id="features-showcase"
          className="mx-auto w-full max-w-7xl 2xl:max-w-[1520px] px-4 py-12 sm:px-6 sm:py-20 lg:px-8 space-y-20 sm:space-y-24"
        >
          <div data-cine="reveal" className="max-w-2xl space-y-2">
            <span className="section-kicker text-cyan-300">Built For Real-Time Scale</span>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
              Four Pillars of the Modern Stadium.
            </h2>
          </div>

          {FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            const reversed = idx % 2 === 1;
            const accentText =
              feat.accent === 'emerald'
                ? 'text-emerald-300'
                : feat.accent === 'cyan'
                ? 'text-cyan-300'
                : feat.accent === 'teal'
                ? 'text-teal-300'
                : 'text-amber-300';
            const accentBorder =
              feat.accent === 'emerald'
                ? 'border-emerald-400/25'
                : feat.accent === 'cyan'
                ? 'border-cyan-400/25'
                : feat.accent === 'teal'
                ? 'border-teal-400/25'
                : 'border-amber-400/25';
            const accentGlow =
              feat.accent === 'emerald'
                ? 'from-emerald-500/20 via-transparent to-cyan-500/10'
                : feat.accent === 'cyan'
                ? 'from-cyan-500/20 via-transparent to-emerald-500/10'
                : feat.accent === 'teal'
                ? 'from-teal-500/22 via-transparent to-cyan-500/12'
                : 'from-amber-500/18 via-transparent to-emerald-500/10';

            return (
              <div
                key={feat.id}
                data-cine="reveal"
                className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12"
              >
                {/* Text Column */}
                <div className={`space-y-5 lg:col-span-6 ${reversed ? 'lg:order-2' : ''}`}>
                  <div className={`inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] ${accentText}`}>
                    <Icon className="h-4 w-4" />
                    <span>{feat.kicker}</span>
                  </div>

                  <h3 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {feat.title}
                  </h3>

                  <p className="text-sm sm:text-base leading-relaxed text-slate-300 max-w-xl">
                    {feat.body}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {feat.metrics.map((m) => (
                      <span
                        key={m}
                        className="stat-mono rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold text-slate-200"
                      >
                        {m}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      to={feat.ctaTo}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:border-emerald-400/55 hover:bg-emerald-500/15 hover:text-emerald-200"
                    >
                      <span>{feat.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    {feat.secondaryTo && (
                      <Link
                        to={feat.secondaryTo}
                        className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-slate-300 transition hover:text-amber-300"
                      >
                        <span>{feat.secondaryLabel} →</span>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Visual Editorial Panel */}
                <div className={`lg:col-span-6 ${reversed ? 'lg:order-1' : ''}`}>
                  <div
                    className={`group relative overflow-hidden rounded-3xl border ${accentBorder} bg-gradient-to-br ${accentGlow} bg-[#060f1f] aspect-[16/10] shadow-2xl`}
                  >
                    {feat.image ? (
                      <>
                        <img
                          src={feat.image}
                          alt="Night cricket stadium aerial view"
                          loading="eager"
                          decoding="async"
                          className="h-full w-full object-cover opacity-80 transition-transform duration-700 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#040812]/90 via-transparent to-[#040812]/30" />
                      </>
                    ) : (
                      <div className="relative flex h-full w-full flex-col justify-between p-6 sm:p-8">
                        <div className="flex items-center justify-between text-[10px] stat-mono uppercase tracking-[0.18em] text-slate-400">
                          <span>{feat.title}</span>
                          <span className={accentText}>ACTIVE MODULE</span>
                        </div>

                        {feat.id === 'matchpulse' && (
                          <div className="space-y-2.5 my-auto">
                            <div className="rounded-xl border border-cyan-400/30 bg-[#040812]/80 px-4 py-3 text-xs text-slate-200">
                              <span className="stat-mono text-[10px] text-cyan-300 block mb-1">ASK THE MATCH · MONGODB VERIFIED</span>
                              &ldquo;What is the current score and run rate?&rdquo;
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-emerald-300 stat-mono">
                              <Zap className="h-3.5 w-3.5" />
                              <span>Grounded Gemini response · zero invented statistics</span>
                            </div>
                          </div>
                        )}

                        {feat.id === 'what-if' && (
                          <div className="my-auto space-y-3">
                            <div className="grid grid-cols-12 items-end gap-1.5 h-28">
                              {[18, 28, 44, 62, 85, 96, 78, 56, 38, 24, 16, 10].map((h, i) => (
                                <div key={i} className="flex h-full items-end gap-0.5">
                                  <div
                                    style={{ height: `${Math.max(8, h - (i > 5 ? 12 : -8))}%` }}
                                    className="w-1/2 rounded-t bg-cyan-400/45"
                                  />
                                  <div
                                    style={{ height: `${h}%` }}
                                    className="w-1/2 rounded-t bg-emerald-400/80"
                                  />
                                </div>
                              ))}
                            </div>
                            <div className="flex justify-between text-[10px] stat-mono text-slate-400">
                              <span className="text-cyan-300">■ Actual Branch</span>
                              <span className="text-emerald-300">■ Hypothetical (1,000 sims)</span>
                            </div>
                          </div>
                        )}

                        {feat.id === 'fan-stadium' && (
                          <div className="my-auto space-y-3">
                            <div className="grid grid-cols-3 gap-2.5 text-center">
                              {['0–5', '6–10', '11+'].map((bucket, bi) => (
                                <div
                                  key={bucket}
                                  className={`rounded-xl border py-3.5 stat-mono ${
                                    bi === 1
                                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                                      : 'border-white/10 bg-[#040812]/70 text-slate-300'
                                  }`}
                                >
                                  <div className="text-base font-extrabold">{bucket}</div>
                                  <div className="text-[10px] text-slate-400">Runs / Over</div>
                                </div>
                              ))}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-300 stat-mono">
                              <span className="inline-flex items-center gap-1.5 text-amber-300">
                                <Trophy className="h-3.5 w-3.5" />
                                10 pts exact · 3 pts adjacent
                              </span>
                              <span className="text-emerald-300">HTTP 422 Guard</span>
                            </div>
                          </div>
                        )}

                        <div className="h-[1px] w-full bg-gradient-to-r from-white/15 via-white/5 to-transparent" />
                      </div>
                    )}

                    <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-[11px] stat-mono text-slate-200">
                      <span className="font-bold">{feat.title}</span>
                      <span className={accentText}>{idx === 0 ? '3D + Live Feed' : 'Interactive'}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* ═══ 4. HOW IT WORKS (3 STEPS) ═══ */}
        <section className="border-y border-white/8 bg-[#050b17]/75">
          <div className="mx-auto w-full max-w-7xl 2xl:max-w-[1520px] px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div data-cine="reveal" className="mb-12 text-center max-w-2xl mx-auto space-y-2">
              <span className="section-kicker text-emerald-300">Effortless Flow</span>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                How It Works
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    data-cine="reveal"
                    className="relative rounded-3xl border border-white/10 bg-[#040812]/80 p-6 sm:p-7 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="stat-mono text-2xl font-extrabold text-emerald-400/90">
                        {item.step}
                      </span>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/12 text-emerald-300">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                    <h3 className="font-display text-lg font-bold text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ═══ 5. FINAL CALL TO ACTION ═══ */}
        <section className="relative overflow-hidden py-20 sm:py-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_50%,rgba(16,185,129,0.18),transparent_70%)]"
          />
          <div
            data-cine="reveal"
            className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 space-y-7"
          >
            <h2 className="font-display text-[clamp(2rem,1.4rem+2.8vw,3.75rem)] font-extrabold leading-[1.06] tracking-tight text-white">
              YOUR NEXT CRICKET EXPERIENCE{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                STARTS HERE.
              </span>
            </h2>
            <p className="mx-auto max-w-xl text-sm sm:text-base text-slate-300">
              Every ball persisted, replayed in exact order, explained by AI, and ready to fork into a thousand alternate endings.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                ref={finalCtaRef}
                type="button"
                onClick={handleEnterKrikbuzz}
                onMouseEnter={() => animateBtn(finalCtaRef.current, true)}
                onMouseLeave={() => animateBtn(finalCtaRef.current, false)}
                className="group inline-flex min-h-[54px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl border border-emerald-200/60 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-8 text-xs sm:text-sm font-extrabold uppercase tracking-[0.14em] text-stadium-950 shadow-[0_0_42px_-6px_rgba(16,185,129,0.85)] transition-shadow hover:shadow-[0_0_52px_-4px_rgba(34,211,238,0.8)]"
              >
                <span>ENTER KRIKBUZZ</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
              <Link
                to="/what-if"
                className="inline-flex min-h-[54px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-7 text-xs sm:text-sm font-bold uppercase tracking-[0.1em] text-slate-100 transition hover:border-cyan-400/50 hover:text-cyan-200"
              >
                <FlaskConical className="h-4 w-4 text-cyan-300" />
                <span>What-If Lab</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-white/8 bg-[#03060f] py-8 text-xs text-slate-400">
        <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-[1520px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-display font-bold text-white">
            <Zap className="h-4 w-4 text-emerald-400 fill-current" />
            <span>KRIKBUZZ LIVE</span>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/centre" className="hover:text-emerald-300 transition">Centre</Link>
            <Link to="/live" className="hover:text-emerald-300 transition">Live Match</Link>
            <Link to="/predictions" className="hover:text-emerald-300 transition">Predictions</Link>
            <Link to="/chat" className="hover:text-emerald-300 transition">Fan Chat</Link>
            <Link to="/ask" className="hover:text-emerald-300 transition">Ask AI</Link>
            <Link to="/what-if" className="hover:text-emerald-300 transition">What-If Lab</Link>
            <Link to="/stream" className="hover:text-emerald-300 transition">Stream</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
