import React, { useState, useEffect, useRef, useCallback } from 'react';
import { User } from '../types';
import {
  Lock,
  Mail,
  ArrowRight,
  ArrowUpRight,
  User as UserIcon,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  Menu,
  X,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion, useScroll, useTransform } from 'motion/react';
import Logo from '../components/Logo';
import Reveal from '../components/Reveal';
import ScrollHighlightText from '../components/ScrollHighlightText';
import { apiFetch } from '../api/client';

type AuthMode = 'login' | 'signup';

interface LoginProps {
  onLogin: (user: User) => void;
}

const HERO_SLIDES = [
  {
    src: '/images/hero-editorial.jpg',
    alt: 'Contemporary luxury residential terrace in Bengaluru with curved timber soffit, glass pavilion, olive tree and golden-hour skyline',
    line1: 'Spaces That Inspire.',
    line2: 'Homes That Belong.',
  },
  {
    src: '/images/hero-slide-2-1920.jpg',
    alt: 'Curved luxury residential tower in Bengaluru with warm balcony strip lighting and reflecting pool',
    line1: 'Designed for Today.',
    line2: 'Built for Generations.',
  },
  {
    src: '/images/hero-slide-3-1920.jpg',
    alt: 'Architectural close-up of warm timber balcony soffits, cascading vertical gardens and glowing interiors',
    line1: 'Beyond Architecture.',
    line2: 'A Better Way to Live.',
  },
  {
    src: '/images/hero-slide-4-1920.jpg',
    alt: 'Timber-clad arrival pavilion canopy and manicured tropical gardens beneath a curved residential tower',
    line1: 'Built on Trust.',
    line2: 'Focused on Tomorrow.',
  },
] as const;

const NAV_LINKS = [
  { id: 'about', label: 'About Us' },
  { id: 'contact', label: 'Contact' },
];

const iconCls = 'absolute left-3.5 top-1/2 -translate-y-1/2 text-redhill-muted w-[17px] h-[17px] pointer-events-none';
const toggleCls = 'absolute right-3 top-1/2 -translate-y-1/2 text-redhill-muted hover:text-redhill-charcoal transition-colors cursor-pointer p-1';
const errorCls = 'p-3.5 bg-red-50 border border-red-200 text-red-800 text-sm rounded-md font-medium';
const successCls = 'p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-md font-medium flex items-center gap-2';

const Spinner = () => (
  <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden="true" />
);

export default function Login({ onLogin }: LoginProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // Login / Signup state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Status & feedback state
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Landing presentation state
  const reduceMotion = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [accessDrawerOpen, setAccessDrawerOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const heroRef = useRef<HTMLElement>(null);
  const aboutRef = useRef<HTMLElement>(null);
  const inlineFormRef = useRef<HTMLDivElement>(null);
  const drawerFormRef = useRef<HTMLDivElement>(null);
  const activeSectionRef = useRef<string | null>(null);
  activeSectionRef.current = activeSection;

  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroScale = useTransform(heroScroll, [0, 1], [1, 1.12]);
  const heroParallaxY = useTransform(heroScroll, [0, 1], [0, 36]);

  const { scrollYProgress: aboutScroll } = useScroll({
    target: aboutRef,
    offset: ['start end', 'end start'],
  });
  const aboutScale = useTransform(aboutScroll, [0, 1], [1, 1.08]);

  const completeLogin = (user: User) => {
    setEntering(true);
    window.setTimeout(() => onLogin(user), reduceMotion ? 0 : 240);
  };

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (reduceMotion || heroPaused || accessDrawerOpen || mobileNavOpen) return;
    const id = window.setInterval(() => {
      setActiveSlide(prev => (prev + 1) % HERO_SLIDES.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [reduceMotion, heroPaused, accessDrawerOpen, mobileNavOpen]);

  // Track which section is in view
  useEffect(() => {
    const els = NAV_LINKS.map(l => document.getElementById(l.id)).filter(Boolean) as HTMLElement[];
    if (!('IntersectionObserver' in window) || els.length === 0) return;
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
          else if (entry.target.id === activeSectionRef.current && entry.boundingClientRect.top > 0) setActiveSection(null);
        });
      },
      { rootMargin: '-40% 0px -45% 0px' }
    );
    els.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Escape & scroll lock for mobile nav and access drawer
  useEffect(() => {
    if (!mobileNavOpen && !accessDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
        setAccessDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileNavOpen, accessDrawerOpen]);

  // Focus first field when the slide-over access drawer opens
  useEffect(() => {
    if (!accessDrawerOpen) return;
    const t = window.setTimeout(() => {
      drawerFormRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    }, reduceMotion ? 0 : 220);
    return () => window.clearTimeout(t);
  }, [accessDrawerOpen, reduceMotion]);

  const openAccessDrawer = useCallback((mode?: 'login' | 'signup') => {
    setMobileNavOpen(false);
    if (mode) { setAuthMode(mode); setError(''); setSuccessMsg(''); }
    setAccessDrawerOpen(true);
  }, []);

  const scrollToAccessSection = useCallback(() => {
    setMobileNavOpen(false);
    const el = document.getElementById('access');
    el?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(() => {
      inlineFormRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    }, reduceMotion ? 0 : 500);
  }, [reduceMotion]);

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  };

  // =====================================================================
  // EXISTING AUTH HANDLERS (preserved verbatim)
  // =====================================================================
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const isLogin = authMode === 'login';
    const cleanEmail = email.trim();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (!isLogin) {
      if (cleanName.length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      if (phoneDigits.length < 10 || phoneDigits.length > 15) {
        setError('Please enter a valid 10–15 digit phone number.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
    } else if (!cleanEmail || !password) {
      setError('Please enter your email, Login ID, or phone number and password.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      const endpoint = isLogin ? '/api/login' : '/api/signup';
      const body = isLogin
        ? { email: cleanEmail, password }
        : { name: cleanName, email: cleanEmail, phone: cleanPhone, password };

      const res = await apiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const user = await res.json();
        if (user.token) {
          try {
            localStorage.setItem('redhill_auth_token', user.token);
          } catch {
            // ignore storage errors in private browsing
          }
        }
        completeLogin(user);
      } else {
        const data = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
        setError(data.error || (isLogin ? 'Login failed' : 'Sign up failed'));
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setError('Server is waking up. Please try again in a moment.');
      } else {
        setError(err?.message || 'Unable to reach the server. Please check your connection.');
      }
    } finally {
      setLoading(false);
    }
  };

  const rise = (delay: number) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  const panelHeading =
    authMode === 'login'
      ? {
          title: 'Welcome to Your Private Investor Portal',
          sub: 'A dedicated space to access your investments, documents and updates.',
        }
      : {
          title: 'Create Your Investor Account',
          sub: 'Register your profile to access Redhill residential developments and portfolio records.',
        };

  // =====================================================================
  // Shared Authentication Form (rendered both in the inline #access
  // section and in the slide-over drawer; state is shared so entered
  // values are always preserved).
  // =====================================================================
  const renderAuthForm = (prefix: string) => (
    <div>
      {(authMode === 'login' || authMode === 'signup') && (
        <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 border-b border-redhill-line mb-6">
          {(['login', 'signup'] as const).map(mode => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={authMode === mode}
              onClick={() => { setAuthMode(mode); setError(''); setSuccessMsg(''); }}
              className={`relative pb-3 text-xs uppercase tracking-[0.16em] font-semibold transition-colors cursor-pointer ${
                authMode === mode ? 'text-rh-botanical' : 'text-redhill-muted hover:text-rh-botanical'
              }`}
            >
              {mode === 'login' ? 'Sign In' : 'Create Account'}
              {authMode === mode && (
                <span className="absolute inset-x-0 -bottom-px h-[2px] bg-rh-botanical" />
              )}
            </button>
          ))}
        </div>
      )}

      {(authMode === 'login' || authMode === 'signup') && (
        <form onSubmit={handleAuthSubmit} className="space-y-5">
          {authMode === 'signup' && (
            <>
              <div>
                <label htmlFor={`${prefix}-name`} className="field-label">Full Name</label>
                <div className="relative">
                  <UserIcon className={iconCls} />
                  <input
                    id={`${prefix}-name`}
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="field field-icon-left"
                    placeholder="Full legal name"
                    required
                  />
                </div>
              </div>
              <div>
                <label htmlFor={`${prefix}-phone`} className="field-label">Phone Number</label>
                <div className="relative">
                  <Phone className={iconCls} />
                  <input
                    id={`${prefix}-phone`}
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="field field-icon-left"
                    placeholder="+91 98765 43210"
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor={`${prefix}-id`} className="field-label">
              {authMode === 'login' ? 'Email, Login ID or Phone Number' : 'Email Address'}
            </label>
            <div className="relative">
              <Mail className={iconCls} />
              <input
                id={`${prefix}-id`}
                type="text"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field field-icon-left"
                placeholder={authMode === 'login' ? 'name@example.com, jo210 or +91…' : 'name@example.com'}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${prefix}-pwd`} className="field-label">Password</label>
            <div className="relative">
              <Lock className={iconCls} />
              <input
                id={`${prefix}-pwd`}
                type={showPassword ? 'text' : 'password'}
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field field-icon-left field-icon-right"
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className={toggleCls}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && <div role="alert" className={errorCls}>{error}</div>}
          {successMsg && (
            <div role="status" className={successCls}>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 bg-[#0C2321] hover:bg-[#133330] text-rh-ivory text-xs font-medium uppercase tracking-[0.14em] rounded-none transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group">
            {loading ? (
              <><Spinner />{authMode === 'login' ? 'Signing In…' : 'Registering…'}</>
            ) : (
              <>
                {authMode === 'login' ? 'Sign In to Portfolio' : 'Create Account'}
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </>
            )}
          </button>

          <p className="text-center text-[11px] text-redhill-muted pt-1">
            Dedicated portal for registered Redhill Infra investors and partners.
          </p>
        </form>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-redhill-ivory text-redhill-charcoal">

      {/* ================================================================ */}
      {/* MINIMAL ARCHITECTURAL NAVIGATION BAR                              */}
      {/* ================================================================ */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 text-rh-black ${
          scrolled
            ? 'bg-rh-ivory/95 backdrop-blur-md shadow-[0_8px_24px_-20px_rgba(12,35,33,0.16)]'
            : ''
        }`}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          ...(scrolled
            ? {}
            : {
                minHeight: '110px',
                background: 'linear-gradient(to bottom, rgba(244, 240, 226, 0.5) 0%, rgba(244, 240, 226, 0) 100%)',
              }),
        }}
      >
        <div className="page-container h-16 sm:h-20 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="justify-self-start flex items-center shrink-0">
            <a
              href="#top"
              onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }}
              aria-label="Red Hill Infra — home"
              className="shrink-0 focus-visible:outline-2 focus-visible:outline-[#0C2321] focus-visible:outline-offset-4"
            >
              <Logo variant="dark" />
            </a>
          </div>

          <nav aria-label="Primary" className="hidden md:flex items-center justify-center gap-10 lg:gap-12 justify-self-center">
            {NAV_LINKS.map(link => (
              <a
                key={link.id}
                href={`#${link.id}`}
                onClick={(e) => { e.preventDefault(); scrollToSection(link.id); }}
                aria-current={activeSection === link.id ? 'true' : undefined}
                className={`nav-link text-[14px] tracking-[0.03em] whitespace-nowrap transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-[#0C2321] focus-visible:outline-offset-4 ${
                  activeSection === link.id
                    ? 'text-[#0C2321] font-semibold'
                    : 'text-rh-black/85 hover:text-[#0C2321] font-medium'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center justify-end gap-2 justify-self-end">
            <button
              type="button"
              onClick={() => openAccessDrawer('login')}
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3 sm:px-5 text-[11px] sm:text-[12px] font-medium tracking-[0.04em] sm:tracking-[0.06em] bg-[#FAF8F0] hover:bg-[#F6F0D8] text-[#0C2321] border border-[#0C2321] transition-colors cursor-pointer whitespace-nowrap rounded-none focus-visible:outline-2 focus-visible:outline-[#0C2321] focus-visible:outline-offset-2"
            >
              Investor Access
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav"
              className="md:hidden w-10 h-10 inline-flex items-center justify-center text-rh-black hover:bg-rh-black/5 transition-colors cursor-pointer rounded-none focus-visible:outline-2 focus-visible:outline-[#0C2321] focus-visible:outline-offset-2"
            >
              <Menu className="w-6 h-6" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="md:hidden fixed inset-0 z-50" id="mobile-nav" role="dialog" aria-modal="true" aria-label="Navigation">
            <motion.div
              className="absolute inset-0 bg-redhill-ink/45"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.div
              className="absolute right-0 top-0 h-full w-[86%] max-w-sm bg-rh-ivory border-l border-rh-stone flex flex-col"
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="h-20 px-5 flex items-center justify-between border-b border-redhill-line">
                <Logo />
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  autoFocus
                  className="w-11 h-11 inline-flex items-center justify-center rounded-md text-redhill-charcoal hover:bg-redhill-sand transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav aria-label="Mobile" className="flex-1 px-5 py-6 flex flex-col">
                {NAV_LINKS.map((link, i) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => scrollToSection(link.id)}
                    className="text-left min-h-[56px] border-b border-rh-stone flex items-center justify-between text-base font-medium text-rh-botanical cursor-pointer"
                  >
                    <span><span className="text-redhill-gold text-xs font-mono tracking-[0.18em] mr-3">0{i + 1}</span>{link.label}</span>
                    <ArrowRight className="w-4 h-4 text-redhill-muted" />
                  </button>
                ))}
              </nav>
              <div className="p-5 border-t border-rh-stone" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
                <button type="button" onClick={() => openAccessDrawer('login')} className="btn-botanical w-full">
                  <Lock className="w-4 h-4" />
                  Investor Access
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* SLIDE-OVER INVESTOR ACCESS DRAWER                                 */}
      {/* ================================================================ */}
      <AnimatePresence>
        {accessDrawerOpen && (
          <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Investor Access">
            <motion.div
              className="absolute inset-0 bg-redhill-ink/45 backdrop-blur-[2px]"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setAccessDrawerOpen(false)}
            />
            <motion.div
              ref={drawerFormRef}
              className="absolute right-0 top-0 h-full w-full max-w-[460px] bg-white border-l border-redhill-line shadow-2xl flex flex-col overflow-y-auto"
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ duration: reduceMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="h-20 px-6 sm:px-8 border-b border-redhill-line flex items-center justify-between shrink-0">
                <span className="eyebrow text-redhill-gold">Redhill Investor Portal</span>
                <button
                  type="button"
                  onClick={() => setAccessDrawerOpen(false)}
                  aria-label="Close Investor Access"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-md text-redhill-muted hover:text-redhill-charcoal hover:bg-redhill-sand transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 sm:p-8 flex-1">
                <h2 className="font-serif text-2xl sm:text-3xl text-redhill-charcoal font-semibold tracking-tight">
                  {panelHeading.title}
                </h2>
                <p className="text-sm text-redhill-muted mt-1.5 mb-7 leading-relaxed">{panelHeading.sub}</p>
                {renderAuthForm('drawer')}
              </div>

              <div className="px-6 sm:px-8 py-4 border-t border-redhill-line bg-redhill-ivory text-xs text-redhill-muted flex items-center justify-between">
                <span>Concierge Desk</span>
                <span className="font-mono text-redhill-charcoal">invest@redhillinfra.com</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* FULL-VIEWPORT ARCHITECTURAL EDITORIAL HERO                        */}
      {/* ================================================================ */}
      <section
        id="top"
        ref={heroRef}
        aria-roledescription="carousel"
        aria-label="Red Hill Infra architectural showcase"
        className="relative min-h-[100dvh] w-full flex flex-col lg:flex-row lg:items-center overflow-hidden bg-[#F6F0D8] text-rh-black"
      >
        {/* Desktop full-bleed background photography with scroll-driven zoom & parallax */}
        <motion.div
          className="hidden lg:block absolute inset-0 will-change-transform"
          style={reduceMotion ? undefined : { scale: heroScale, y: heroParallaxY }}
        >
          {HERO_SLIDES.map((slide, idx) => {
            const isCurrent = idx === activeSlide;
            return (
              <img
                key={slide.src}
                src={slide.src}
                alt={slide.alt}
                aria-hidden={!isCurrent}
                loading={idx === 0 ? 'eager' : 'lazy'}
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                decoding="async"
                style={{ filter: 'contrast(1.08) saturate(1.12)' }}
                className={`absolute inset-0 w-full h-full object-cover object-right select-none transition-opacity duration-700 ease-out ${
                  isCurrent ? 'opacity-100 z-0' : 'opacity-0 pointer-events-none'
                }`}
              />
            );
          })}
        </motion.div>

        {/* Cream overlay limited strictly to the area behind the text, fading out before the building */}
        <div
          className="hidden lg:block absolute inset-0 pointer-events-none z-[1]"
          style={{
            background:
              activeSlide === 0
                ? 'linear-gradient(90deg, rgba(244, 240, 226, 0.82) 0%, rgba(244, 240, 226, 0.45) 30%, rgba(244, 240, 226, 0) 48%)'
                : 'linear-gradient(90deg, rgba(244, 240, 226, 0.92) 0%, rgba(244, 240, 226, 0.72) 32%, rgba(244, 240, 226, 0) 54%)',
          }}
        />

        {/* Hero Editorial Content */}
        <div className="page-container relative z-10 pt-24 pb-8 sm:pt-28 sm:pb-10 lg:pt-32 lg:pb-24">
          <div className="max-w-[380px] xl:max-w-[560px]">
            <motion.p
              {...rise(0.05)}
              className="font-serif text-[19px] sm:text-[22px] xl:text-[24px] font-normal tracking-[0.01em] text-rh-black/85 mb-2.5 sm:mb-4"
            >
              Red Hill Infra, Bengaluru
            </motion.p>

            <div className="min-h-[5.4rem] sm:min-h-[6.6rem] xl:min-h-[9.2rem] overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.h1
                  key={activeSlide}
                  initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -14 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="font-serif font-light text-rh-black text-[clamp(2.45rem,4.7vw,4.375rem)] leading-[1.06] tracking-[-0.015em]"
                >
                  {HERO_SLIDES[activeSlide].line1}
                  <span className="block">{HERO_SLIDES[activeSlide].line2}</span>
                </motion.h1>
              </AnimatePresence>
            </div>

            <motion.p
              {...rise(0.22)}
              className="mt-4 sm:mt-6 text-[15px] sm:text-[16px] xl:text-[17px] leading-[1.6] text-rh-black/85 font-normal max-w-[350px] xl:max-w-md"
            >
              Thoughtfully designed residences and developments where contemporary architecture, nature and everyday comfort come together.
            </motion.p>

            <motion.div {...rise(0.3)} className="mt-6 sm:mt-8 lg:mt-9">
              <button
                type="button"
                onClick={() => openAccessDrawer('login')}
                className="inline-flex items-center justify-center min-h-[48px] sm:min-h-[50px] px-7 bg-[#0C2321] hover:bg-[#133330] text-rh-ivory text-[13px] font-medium tracking-[0.06em] rounded-none transition-colors duration-250 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0C2321] focus-visible:outline-offset-2"
              >
                Explore Our Projects
              </button>
            </motion.div>

            {/* Minimal slide indicators + manual & pause controls */}
            <div
              className="mt-7 sm:mt-9 flex items-center gap-3"
              onMouseEnter={() => setHeroPaused(true)}
            >
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Hero slides">
                {HERO_SLIDES.map((s, idx) => (
                  <button
                    key={s.line1}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeSlide}
                    aria-label={`Slide ${idx + 1}: ${s.line1} ${s.line2}`}
                    onClick={() => {
                      setActiveSlide(idx);
                      setHeroPaused(true);
                    }}
                    className={`h-[2px] transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0C2321] focus-visible:outline-offset-4 ${
                      idx === activeSlide ? 'w-8 bg-[#0C2321]' : 'w-4 bg-rh-black/25 hover:bg-rh-black/55'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-mono tracking-[0.14em] text-rh-black/65 tabular-nums ml-1">
                0{activeSlide + 1} / 0{HERO_SLIDES.length}
              </span>
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => {
                    setActiveSlide(prev => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
                    setHeroPaused(true);
                  }}
                  className="w-7 h-7 inline-flex items-center justify-center text-rh-black/70 hover:text-[#0C2321] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0C2321]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => {
                    setActiveSlide(prev => (prev + 1) % HERO_SLIDES.length);
                    setHeroPaused(true);
                  }}
                  className="w-7 h-7 inline-flex items-center justify-center text-rh-black/70 hover:text-[#0C2321] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0C2321]"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={heroPaused ? 'Resume slideshow' : 'Pause slideshow'}
                  aria-pressed={heroPaused}
                  onClick={() => setHeroPaused(p => !p)}
                  className="w-7 h-7 inline-flex items-center justify-center text-rh-black/70 hover:text-[#0C2321] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0C2321]"
                >
                  {heroPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile / Tablet crisp architectural visual below text (zero haze over the building) */}
        <div className="lg:hidden relative w-full flex-1 min-h-[360px] sm:min-h-[440px] overflow-hidden">
          {HERO_SLIDES.map((slide, idx) => {
            const isCurrent = idx === activeSlide;
            return (
              <img
                key={slide.src}
                src={slide.src}
                alt={slide.alt}
                aria-hidden={!isCurrent}
                loading={idx === 0 ? 'eager' : 'lazy'}
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                decoding="async"
                style={{ filter: 'contrast(1.08) saturate(1.12)' }}
                className={`absolute inset-0 w-full h-full object-cover object-[72%_center] select-none transition-opacity duration-700 ease-out ${
                  isCurrent ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              />
            );
          })}
          <div
            className="absolute inset-x-0 top-0 h-12 pointer-events-none"
            style={{
              background: 'linear-gradient(to bottom, #F6F0D8 0%, rgba(246, 240, 216, 0) 100%)',
            }}
          />
        </div>

        {/* Discreet Conceptual Render attribution */}
        <span className="absolute right-4 bottom-4 sm:right-8 sm:bottom-6 z-10 text-[10px] uppercase tracking-[0.2em] text-rh-ivory/90 bg-[#0C2321]/75 px-2.5 py-1">
          Conceptual Render
        </span>
      </section>

      {/* ================================================================ */}
      {/* 01 — ABOUT RED HILL INFRA (Editorial Architecture & Philosophy)    */}
      {/* ================================================================ */}
      <section id="about" ref={aboutRef} className="relative bg-rh-ivory text-rh-black py-16 sm:py-24 lg:py-28 border-b border-rh-champagne/35">
        <div className="page-container">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            {/* Left: Editorial Intro */}
            <div className="lg:col-span-5">
              <Reveal>
                <div className="flex items-center gap-3 mb-4">
                  <span className="w-8 h-px bg-rh-champagne" aria-hidden="true" />
                  <span className="text-[12px] sm:text-[13px] uppercase tracking-[0.22em] text-[#0C2321] font-bold">
                    About Red Hill Infra
                  </span>
                </div>
                <h2 className="font-serif text-[clamp(2.25rem,3.4vw,3.15rem)] font-light text-rh-black leading-[1.1] tracking-[-0.015em]">
                  Contemporary residential communities, transparently developed.
                </h2>
              </Reveal>
              <ScrollHighlightText
                text="Red Hill Infra Pvt Ltd is a Bengaluru-based real estate developer focused on boutique residential communities built around enduring materials, natural light and accountable execution."
                className="mt-5 text-[16px] sm:text-[17px] text-rh-black leading-[1.7] font-light"
              />
            </div>

            {/* Right: Crisp Architectural Photography with scroll-driven zoom */}
            <div className="lg:col-span-7">
              <Reveal>
                <div className="relative aspect-[16/10] overflow-hidden border border-rh-champagne/45 bg-rh-soft-ivory">
                  <motion.div
                    className="w-full h-full will-change-transform"
                    style={reduceMotion ? undefined : { scale: aboutScale }}
                  >
                    <picture className="block w-full h-full">
                      <source
                        type="image/avif"
                        srcSet="/images/experience-feature-800.avif 800w, /images/experience-feature-1200.avif 1200w, /images/experience-feature-1920.avif 1920w"
                        sizes="(min-width: 1024px) 58vw, 100vw"
                      />
                      <source
                        type="image/webp"
                        srcSet="/images/experience-feature-800.webp 800w, /images/experience-feature-1200.webp 1200w, /images/experience-feature-1920.webp 1920w"
                        sizes="(min-width: 1024px) 58vw, 100vw"
                      />
                      <img
                        src="/images/experience-feature-1200.jpg"
                        srcSet="/images/experience-feature-800.jpg 800w, /images/experience-feature-1200.jpg 1200w, /images/experience-feature-1920.jpg 1920w"
                        sizes="(min-width: 1024px) 58vw, 100vw"
                        width={1920}
                        height={1434}
                        alt="Curved travertine and timber-soffit residential development with landscaped courtyard in Bengaluru"
                        loading="lazy"
                        decoding="async"
                        style={{ filter: 'contrast(1.06) saturate(1.08)' }}
                        className="w-full h-full object-cover"
                      />
                    </picture>
                  </motion.div>
                  <span className="absolute right-4 bottom-4 text-[10px] uppercase tracking-[0.2em] text-rh-ivory/90 bg-[#0C2321]/75 px-2.5 py-1">
                    Conceptual Render
                  </span>
                </div>
              </Reveal>
            </div>
          </div>

          {/* Full-width Editorial Pillars Row with progressive text highlighting */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-14 border-t border-rh-champagne/45 pt-10 mt-12 sm:mt-14">
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#0C2321] font-semibold mb-2.5">
                Development Philosophy
              </p>
              <ScrollHighlightText
                text="Every project pairs clean contemporary architecture with landscaped open courts, thoughtful spatial planning and statutory clarity from land title through handover."
                className="text-[15px] text-rh-black leading-[1.7] font-light max-w-xl"
              />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#0C2321] font-semibold mb-2.5">
                Investor Stewardship
              </p>
              <ScrollHighlightText
                text="Registered investors receive direct portal access to allotted square footage, audited capital ledger entries, construction milestones and project documentation."
                className="text-[15px] text-rh-black leading-[1.7] font-light max-w-xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 02 — PRIVATE INVESTOR ACCESS                                      */}
      {/* ================================================================ */}
      <section id="access" className="py-16 sm:py-24 lg:py-28 bg-[#FAF8F0]">
        <div className="page-container">
          <div className="overflow-hidden grid grid-cols-1 lg:grid-cols-12 border border-rh-champagne/45 bg-white shadow-[0_24px_60px_-32px_rgba(12,35,33,0.12)]">
            {/* Left Column: Deep Forest Green Editorial Presentation */}
            <div className="lg:col-span-6 relative min-h-[340px] sm:min-h-[400px] lg:min-h-[600px] flex flex-col justify-between p-7 sm:p-10 lg:p-12 text-white bg-[#0C2321] overflow-hidden">
              <picture className="absolute inset-0 block w-full h-full">
                <source
                  type="image/avif"
                  srcSet="/images/access-portal-800.avif 800w, /images/access-portal-1200.avif 1200w, /images/access-portal-1920.avif 1920w"
                  sizes="(min-width: 1024px) 48vw, 100vw"
                />
                <source
                  type="image/webp"
                  srcSet="/images/access-portal-800.webp 800w, /images/access-portal-1200.webp 1200w, /images/access-portal-1920.webp 1920w"
                  sizes="(min-width: 1024px) 48vw, 100vw"
                />
                <img
                  src="/images/access-portal-1200.jpg"
                  srcSet="/images/access-portal-800.jpg 800w, /images/access-portal-1200.jpg 1200w, /images/access-portal-1920.jpg 1920w"
                  sizes="(min-width: 1024px) 48vw, 100vw"
                  width={1920}
                  height={2571}
                  alt="Architectural twilight view of a contemporary Red Hill residential development in Bengaluru"
                  loading="lazy"
                  decoding="async"
                  style={{ filter: 'contrast(1.06) saturate(1.1)' }}
                  className="w-full h-full object-cover object-center opacity-65"
                />
              </picture>
              <div className="absolute inset-0 bg-gradient-to-t from-[#0C2321]/92 via-[#0C2321]/55 to-[#0C2321]/30" />

              <div className="relative z-10 flex items-center justify-between gap-4">
                <Logo variant="champagne" />
                <span className="text-[11px] uppercase tracking-[0.22em] text-rh-champagne/90 font-medium">
                  Bengaluru
                </span>
              </div>

              <div className="relative z-10 space-y-4 my-auto py-8">
                <p className="flex items-center gap-3 text-[12px] uppercase tracking-[0.22em] text-rh-champagne font-bold">
                  <span className="w-8 h-px bg-rh-champagne/80" aria-hidden="true" />
                  Private Investor Portal
                </p>
                <h2 className="font-serif text-[clamp(1.85rem,3vw,2.75rem)] text-white font-light leading-[1.12]">
                  Private wealth clarity for every development milestone.
                </h2>
                <p className="text-sm text-rh-ivory/90 leading-relaxed max-w-md font-light">
                  Sign in with your registered email, phone number or login ID to review your investments, allotted square footage, project milestones and documents.
                </p>
              </div>

              <div className="relative z-10 pt-5 border-t border-rh-champagne/30 flex flex-wrap items-center justify-between gap-2 text-xs text-rh-ivory/80">
                <span>Private Client Relationship Desk</span>
                <span className="font-mono text-rh-champagne">invest@redhillinfra.com</span>
              </div>
            </div>

            {/* Right Column: Private Banking Style Login / Registration Form */}
            <div ref={inlineFormRef} className="lg:col-span-6 p-7 sm:p-10 lg:p-14 flex flex-col justify-center bg-white">
              <div className="max-w-md w-full mx-auto">
                <div className="mb-7">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-rh-champagne font-medium mb-2">Investor Access</p>
                  <h3 className="font-serif text-[28px] sm:text-[32px] text-rh-black font-light tracking-tight leading-[1.15]">
                    {panelHeading.title}
                  </h3>
                  <p className="text-sm text-redhill-muted mt-1.5 leading-relaxed">
                    {panelHeading.sub}
                  </p>
                </div>
                {renderAuthForm('inline')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 03 — CONTACT                                                      */}
      {/* ================================================================ */}
      <section id="contact" className="bg-rh-ivory border-t border-rh-champagne/35 py-14 sm:py-20">
        <div className="page-container">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-2 max-w-xl">
              <p className="text-[12px] sm:text-[13px] uppercase tracking-[0.22em] text-[#0C2321] font-bold">Contact</p>
              <h2 className="font-serif text-[clamp(1.85rem,3vw,2.65rem)] text-rh-black font-light tracking-tight">
                Speak with the Red Hill Bengaluru Desk
              </h2>
              <p className="text-sm sm:text-base text-redhill-muted font-light">
                For development enquiries, investor onboarding or scheduling a private site walkthrough, reach our team directly.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 shrink-0 text-sm">
              <div className="border-l border-rh-champagne/60 pl-4">
                <p className="text-[10px] uppercase tracking-[0.18em] text-redhill-muted">Email</p>
                <a href="mailto:invest@redhillinfra.com" className="font-medium text-rh-forest hover:underline underline-offset-4 transition-colors mt-1 block">
                  invest@redhillinfra.com
                </a>
              </div>
              <div className="border-l border-rh-champagne/60 pl-4">
                <p className="text-[10px] uppercase tracking-[0.18em] text-redhill-muted">Telephone</p>
                <a href="tel:+918041239000" className="font-medium text-rh-forest hover:underline underline-offset-4 transition-colors tabular-nums mt-1 block">
                  +91 80 4123 9000
                </a>
              </div>
              <div className="border-l border-rh-champagne/60 pl-4">
                <p className="text-[10px] uppercase tracking-[0.18em] text-redhill-muted">Office Hours</p>
                <p className="font-medium text-rh-black mt-1">Mon–Sat · 9:30–18:30 IST</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* CORPORATE FOOTER (Deep Forest Green)                              */}
      {/* ================================================================ */}
      <footer className="bg-rh-forest text-rh-ivory border-t border-rh-champagne/25 py-10" style={{ paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom))' }}>
        <div className="page-container flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <Logo variant="ivory" />
          <p className="text-xs text-rh-stone/90 font-light">
            © {new Date().getFullYear()} Red Hill Infra Pvt Ltd. Contemporary Residential Developments · Bengaluru, India.
          </p>
        </div>
      </footer>

      {/* Post-login hand-off */}
      <AnimatePresence>
        {entering && (
          <motion.div
            className="fixed inset-0 z-[100] bg-redhill-ivory flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            aria-live="polite"
          >
            <span className="sr-only">Signing you in</span>
            <Logo />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
