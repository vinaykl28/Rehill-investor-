import { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { User, Project, Milestone, LedgerEntry, NotificationLog } from '../types';
import { Link, useLocation, Navigate } from 'react-router-dom';
import {
  MapPin, TrendingUp, ChevronRight, ChevronDown,
  Maximize, Calendar,
  Building2, Phone, Download, FileText,
  BookOpen, ArrowUpRight, Filter, Bell, CheckCheck, LayoutDashboard
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import Layout from '../components/Layout';
import Skeleton from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import StatusChip from '../components/StatusChip';
import ShowcaseExplore from '../components/ShowcaseExplore';
import InteractiveMap from '../components/InteractiveMap';
import Reveal from '../components/Reveal';
import AnimatedNumber from '../components/AnimatedNumber';
import InvestorRelationsDesk from '../components/InvestorRelationsDesk';
import { formatCurrency, formatDate } from '../utils/formatters';
import { apiFetch } from '../api/client';
import { getAssetUrl } from '../config/env';

interface InvestorDashboardProps {
  user: User;
  onLogout: () => void;
}

function formatNumber(n: number | string | undefined | null): string {
  const num = Number(n || 0);
  return (isNaN(num) ? 0 : num).toLocaleString('en-IN');
}

export default function InvestorDashboard({ user, onLogout }: InvestorDashboardProps) {
  const [viewMode, setViewMode] = useState<'portfolio' | 'explore'>('portfolio');
  const [statementOpen, setStatementOpen] = useState(false);
  const [ledgerProjectFilter, setLedgerProjectFilter] = useState<number | 'all'>('all');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<string>('all');
  const statementRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const location = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!statementOpen) return;
    const onDown = (e: MouseEvent) => {
      if (statementRef.current && !statementRef.current.contains(e.target as Node)) {
        setStatementOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatementOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [statementOpen]);

  const { data: notificationData } = useQuery<{ notifications: NotificationLog[]; unreadCount: number }>({
    queryKey: ['investor-notifications'],
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const res = await apiFetch('/api/investor/notifications');
      if (!res.ok) return { notifications: [], unreadCount: 0 };
      const data = await res.json();
      if (Array.isArray(data)) {
        return {
          notifications: data,
          unreadCount: data.filter((n: NotificationLog) => !n.is_read || Number(n.is_read) === 0).length,
        };
      }
      return {
        notifications: Array.isArray(data.notifications) ? data.notifications : [],
        unreadCount: Number(data.unreadCount || 0),
      };
    },
  });

  const unreadNotifications = (notificationData?.notifications || []).filter(
    (n) => !n.is_read || Number(n.is_read) === 0
  );

  const handleMarkAllNotificationsRead = async () => {
    try {
      await apiFetch('/api/investor/notifications/read', { method: 'PATCH' });
      queryClient.invalidateQueries({ queryKey: ['investor-notifications'] });
    } catch {
      // ignore network error
    }
  };

  // Sync top navbar links (Dashboard, My Investments, Ledger, Support) with portfolio view & smooth scroll
  useEffect(() => {
    if (location.pathname === '/dashboard') {
      setViewMode('portfolio');
      if (location.hash) {
        const id = location.hash.replace('#', '');
        window.setTimeout(() => {
          document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        }, 80);
      }
    }
  }, [location.pathname, location.hash, reduceMotion]);

  const { data: projects = [], isLoading: loadingProjects } = useQuery<Project[]>({
    queryKey: ['investor-projects'],
    queryFn: async () => {
      const res = await apiFetch('/api/investor/projects');
      if (!res.ok) throw new Error('Failed to fetch projects');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }
  });

  const { data: newProjects = [] } = useQuery<Project[]>({
    queryKey: ['investor-new-projects'],
    queryFn: async () => {
      const res = await apiFetch('/api/investor/new-projects');
      if (!res.ok) throw new Error('Failed to fetch new projects');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    }
  });

  // Fetch milestones & ledger across assigned projects for the unified dashboard sections
  const { data: portfolioDetails = [] } = useQuery<{
    projectId: number;
    projectName: string;
    milestones: Milestone[];
    ledger: LedgerEntry[];
  }[]>({
    queryKey: ['investor-portfolio-details', projects.map(p => p.id).join(',')],
    enabled: projects.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        projects.map(async (p) => {
          const [detailRes, ledgerRes] = await Promise.all([
            apiFetch(`/api/investor/projects/${p.id}`),
            apiFetch(`/api/investor/ledger/${p.id}`),
          ]);
          const detailData = detailRes.ok ? await detailRes.json() : { milestones: [] };
          const ledgerData = ledgerRes.ok ? await ledgerRes.json() : [];
          return {
            projectId: p.id,
            projectName: p.name,
            milestones: Array.isArray(detailData.milestones) ? detailData.milestones : [],
            ledger: Array.isArray(ledgerData)
              ? ledgerData.map((entry: LedgerEntry) => ({ ...entry, project_name: p.name }))
              : [],
          };
        })
      );
      return results;
    }
  });

  const loading = loadingProjects;

  const totalInvestment = projects.reduce((sum, p) => sum + (Number(p.investment_amount) || 0), 0);
  const totalSqft = projects.reduce((sum, p) => sum + (Number(p.allotted_sqft) || 0), 0);
  const totalMarketValue = projects.reduce((sum, p) => sum + ((Number(p.allotted_sqft) || 0) * (Number(p.market_price_per_sqft) || 0)), 0);
  const avgCompletion = projects.length > 0
    ? Math.round(projects.reduce((sum, p) => sum + (Number(p.completion_percentage) || 0), 0) / projects.length)
    : 0;

  const appreciation = totalMarketValue - totalInvestment;
  const appreciationPercent = totalInvestment > 0 ? ((appreciation / totalInvestment) * 100).toFixed(1) : '0.0';

  const allNotifications = notificationData?.notifications || [];

  const chartData = projects.map(p => ({
    name: p.name,
    Investment: Number(p.investment_amount) || 0,
    Value: (Number(p.allotted_sqft) || 0) * (Number(p.market_price_per_sqft) || 0)
  }));

  // Build historical capital trajectory strictly from actual ledger records
  const historicalPerformance = useMemo(() => {
    const entries: { ts: number; label: string; amount: number }[] = [];
    portfolioDetails.forEach((pd) => {
      pd.ledger.forEach((entry) => {
        const rawDate = entry.transaction_date || entry.created_at;
        if (!rawDate) return;
        const ts = new Date(rawDate).getTime();
        if (!Number.isFinite(ts)) return;
        entries.push({
          ts,
          label: formatDate(rawDate, 'month-year'),
          amount: Number(entry.investment_amount) || 0,
        });
      });
    });

    if (entries.length === 0) return { mode: 'holdings' as const, points: [] as { label: string; invested: number; value: number }[] };

    entries.sort((a, b) => a.ts - b.ts);
    const grouped = new Map<string, number>();
    let running = 0;
    entries.forEach((e) => {
      running += e.amount;
      grouped.set(e.label, running);
    });

    const points = Array.from(grouped.entries()).map(([label, invested]) => ({
      label,
      invested,
      value: invested,
    }));

    if (totalMarketValue > 0 && points.length > 0) {
      points.push({
        label: 'Current',
        invested: totalInvestment,
        value: totalMarketValue,
      });
    }

    return {
      mode: points.length >= 2 ? ('timeline' as const) : ('holdings' as const),
      points,
    };
  }, [portfolioDetails, totalInvestment, totalMarketValue]);

  const allLedgerEntries = useMemo(() => {
    const items: LedgerEntry[] = [];
    portfolioDetails.forEach(pd => {
      if (ledgerProjectFilter === 'all' || ledgerProjectFilter === pd.projectId) {
        pd.ledger.forEach(entry => {
          if (ledgerTypeFilter === 'all' || entry.transaction_type === ledgerTypeFilter) {
            items.push(entry);
          }
        });
      }
    });
    return items;
  }, [portfolioDetails, ledgerProjectFilter, ledgerTypeFilter]);

  const downloadCSV = () => {
    if (projects.length === 0) return;

    const headers = ['Project Name', 'Location', 'Investment Date', 'Investment Amount (INR)', 'Allotted Area (sqft)', 'Buy Rate (INR/sqft)', 'Current Market Rate (INR/sqft)', 'Current Market Value (INR)'];

    const rows = projects.map(p => [
      p.name,
      p.location,
      p.investment_date ? formatDate(p.investment_date) : 'N/A',
      Number(p.investment_amount) || 0,
      Number(p.allotted_sqft) || 0,
      Number(p.price_at_investment) || 0,
      Number(p.market_price_per_sqft) || 0,
      (Number(p.allotted_sqft) || 0) * (Number(p.market_price_per_sqft) || 0)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `redhill_portfolio_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadPDF = async () => {
    if (projects.length === 0) return;

    const element = document.getElementById('portfolio-report');
    if (!element) return;

    try {
      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: '#FAF8F0',
        useCORS: true
      });

      const imgData = canvas.toDataURL('image/jpeg', 1.0);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`redhill_portfolio_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch {
      // PDF export aborted gracefully
    }
  };

  // If projects are still loading, show skeleton placeholder
  if (loading) {
    return (
      <Layout user={user} onLogout={onLogout}>
        <div className="py-20 max-w-[1440px] mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map(i => (
              <div key={i} className="lux-card overflow-hidden h-[460px]">
                <Skeleton type="image" className="h-56" />
                <div className="p-6 space-y-4">
                  <Skeleton type="text" className="w-1/2" />
                  <Skeleton type="text" className="w-1/3" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </Layout>
    );
  }

  // For a new user with 0 assigned projects, directly redirect to Explore New Launches
  if (projects.length === 0) {
    return <Navigate to="/explore" replace />;
  }

  // If toggled into explore mode by an active investor
  if (viewMode === 'explore') {
    return (
      <ShowcaseExplore
        user={user}
        onLogout={onLogout}
        apiProjects={[...projects, ...newProjects]}
        hasInvestments={projects.length > 0}
        onNavigateToPortfolio={() => setViewMode('portfolio')}
      />
    );
  }

  const greeting = (() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  })();

  const firstName = (user?.name || 'Investor').split(' ')[0];

  return (
    <Layout user={user} onLogout={onLogout}>
      {/* ================================================================ */}
      {/* COMPACT WELCOME HEADER                                           */}
      {/* ================================================================ */}
      <section className="bg-[#FAF8F0] border-b border-rh-champagne/30 py-5 sm:py-6">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#66645B] font-medium">
                {greeting} · Private Wealth Portfolio
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl lg:text-[2.15rem] text-rh-black font-light tracking-tight mt-1">
                Welcome back, <span className="italic text-[#0C2321] font-normal">{firstName}</span>
              </h1>
            </div>

            {/* Single Download Statement Dropdown */}
            <div ref={statementRef} className="relative self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setStatementOpen((o) => !o)}
                disabled={projects.length === 0}
                aria-haspopup="menu"
                aria-expanded={statementOpen}
                className="inline-flex items-center gap-2.5 bg-[#0C2321] hover:bg-[#133330] text-white px-4 py-2.5 rounded-sm text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5 text-[#C6A47E]" />
                <span>Download Statement</span>
                <ChevronDown className={`w-3.5 h-3.5 text-white/70 transition-transform duration-200 ${statementOpen ? 'rotate-180' : ''}`} />
              </button>

              {statementOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-white border border-rh-champagne/60 rounded-sm shadow-lg py-1.5 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatementOpen(false);
                      downloadPDF();
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs text-rh-black hover:bg-[#FAF8F0] flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0C2321]" />
                    <div>
                      <p className="font-medium">Portfolio Statement (PDF)</p>
                      <p className="text-[10px] text-[#66645B]">Formatted private wealth report</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setStatementOpen(false);
                      downloadCSV();
                    }}
                    className="w-full text-left px-4 py-2.5 text-xs text-rh-black hover:bg-[#FAF8F0] flex items-center gap-2.5 border-t border-rh-champagne/25 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#C6A47E]" />
                    <div>
                      <p className="font-medium">Holdings &amp; Valuation (CSV)</p>
                      <p className="text-[10px] text-[#66645B]">Spreadsheet export of allocations</p>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Primary Report Container (captured by html2canvas for PDF) */}
      <div id="portfolio-report" className="py-6 sm:py-8 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-8 sm:space-y-10">

        {/* ============================================================== */}
        {/* 01 — PRIVATE WEALTH PORTFOLIO OVERVIEW CARD                    */}
        {/* ============================================================== */}
        <section aria-label="Portfolio Overview" className="space-y-4">
          <Reveal className="bg-[#0C2321] text-white border border-[#C6A47E]/30 rounded-sm p-6 sm:p-8 shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
              {/* Left: Core Wealth Figures */}
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#C6A47E] font-medium">
                    Total Portfolio Value
                  </p>
                  <p className="font-sans text-3xl sm:text-4xl lg:text-[2.6rem] font-light tracking-tight tabular text-white mt-1.5">
                    <AnimatedNumber value={totalMarketValue} formatter={(n) => formatCurrency(Math.round(n))} />
                  </p>
                  <p className="text-xs text-white/60 mt-1">
                    Prevailing valuation across {projects.length} {projects.length === 1 ? 'allocated development' : 'allocated developments'}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/12">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">Invested Capital</p>
                    <p className="font-sans text-base sm:text-lg font-medium tabular text-white mt-1 truncate">
                      <AnimatedNumber value={totalInvestment} formatter={(n) => formatCurrency(Math.round(n))} />
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">Net Appreciation</p>
                    <p className={`font-sans text-base sm:text-lg font-medium tabular mt-1 truncate ${appreciation >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                      <AnimatedNumber
                        value={appreciation}
                        formatter={(n) => `${n >= 0 ? '+' : ''}${formatCurrency(Math.round(n))}`}
                      />
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">Portfolio Growth</p>
                    <p className={`font-sans text-base sm:text-lg font-medium tabular mt-1 truncate ${appreciation >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                      {appreciation >= 0 ? '+' : ''}{appreciationPercent}%
                    </p>
                  </div>
                </div>
              </div>

              {/* Right: Subtle Portfolio Performance Chart (Actual Historical / Holding Data Only) */}
              <div className="lg:col-span-6 lg:border-l lg:border-white/12 lg:pl-8 min-w-0">
                {historicalPerformance.mode === 'timeline' && historicalPerformance.points.length >= 2 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-white/65">
                      <span className="uppercase tracking-[0.16em] text-[#C6A47E]">Capital &amp; Valuation Trajectory</span>
                      <span>Based on recorded ledger history</span>
                    </div>
                    <div className="h-[175px] w-full">
                      <ResponsiveContainer width="100%" height={175}>
                        <AreaChart data={historicalPerformance.points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                          <defs>
                            <linearGradient id="portfolioValueGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#C6A47E" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#C6A47E" stopOpacity={0.02} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.08)" vertical={false} />
                          <XAxis dataKey="label" stroke="rgba(255,255,255,0.5)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis
                            stroke="rgba(255,255,255,0.45)"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => `₹${(Number(v) / 10000000).toFixed(1)}Cr`}
                          />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#FAF8F0', border: '1px solid #C6A47E', borderRadius: '4px', color: '#191919', fontSize: '12px' }}
                            formatter={(value: any, name: any) => [formatCurrency(Number(value) || 0), name === 'value' ? 'Valuation' : 'Invested']}
                          />
                          <Area type="monotone" dataKey="value" name="value" stroke="#C6A47E" strokeWidth={2} fill="url(#portfolioValueGrad)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : chartData.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-white/65">
                      <span className="uppercase tracking-[0.16em] text-[#C6A47E]">Invested vs. Current Valuation</span>
                      <span>By holding</span>
                    </div>
                    <div className="h-[175px] w-full">
                      <ResponsiveContainer width="100%" height={175}>
                        <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.08)" vertical={false} />
                          <XAxis dataKey="name" stroke="rgba(255,255,255,0.55)" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis
                            stroke="rgba(255,255,255,0.45)"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => `₹${(Number(v) / 10000000).toFixed(1)}Cr`}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                            contentStyle={{ backgroundColor: '#FAF8F0', border: '1px solid #C6A47E', borderRadius: '4px', color: '#191919', fontSize: '12px' }}
                            formatter={(value: any) => formatCurrency(Number(value) || 0)}
                          />
                          <Bar dataKey="Investment" name="Invested Capital" fill="rgba(255,255,255,0.32)" radius={[2, 2, 0, 0]} maxBarSize={32} />
                          <Bar dataKey="Value" name="Current Valuation" fill="#C6A47E" radius={[2, 2, 0, 0]} maxBarSize={32} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </Reveal>

          {/* Three Compact Summary Cards Below Portfolio Card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-rh-champagne/45 rounded-sm px-5 py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#66645B]">Active Investments</p>
                <p className="font-sans text-xl font-medium text-rh-black tabular mt-1">
                  {projects.length} {projects.length === 1 ? 'Development' : 'Developments'}
                </p>
                <p className="text-xs text-[#66645B] mt-0.5">{avgCompletion}% average construction progress</p>
              </div>
              <Building2 className="w-5 h-5 text-[#C6A47E] shrink-0" />
            </div>

            <div className="bg-white border border-rh-champagne/45 rounded-sm px-5 py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#66645B]">Allotted Area</p>
                <p className="font-sans text-xl font-medium text-rh-black tabular mt-1">
                  <AnimatedNumber value={totalSqft} formatter={(n) => `${formatNumber(Math.round(n))} sq.ft.`} />
                </p>
                <p className="text-xs text-[#66645B] mt-0.5">Verified portfolio footprint</p>
              </div>
              <Maximize className="w-5 h-5 text-[#C6A47E] shrink-0" />
            </div>

            <a
              href="#recent-activity"
              className="bg-white border border-rh-champagne/45 hover:border-[#0C2321]/50 rounded-sm px-5 py-4 flex items-center justify-between gap-4 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#66645B]">New Project Updates</p>
                <p className="font-sans text-xl font-medium text-rh-black tabular mt-1">
                  {unreadNotifications.length} {unreadNotifications.length === 1 ? 'Unread Update' : 'Unread Updates'}
                </p>
                <p className="text-xs text-[#66645B] mt-0.5">
                  {unreadNotifications.length > 0 ? 'View recent activity below' : 'All updates reviewed'}
                </p>
              </div>
              <Bell className="w-5 h-5 text-[#C6A47E] shrink-0" />
            </a>
          </div>
        </section>

        {/* ============================================================== */}
        {/* 02 — YOUR INVESTMENTS (Architectural Image Cards)              */}
        {/* ============================================================== */}
        <section id="investments">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow text-[#C6A47E] mb-1">Portfolio Holdings</p>
              <h2 className="font-serif text-2xl sm:text-3xl text-rh-black font-light">Your Investments</h2>
            </div>
            <span className="text-xs text-[#66645B] bg-white border border-rh-champagne/45 px-3.5 py-1.5 rounded-sm tabular">
              {projects.length} {projects.length === 1 ? 'Property' : 'Properties'}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[1, 2].map(i => (
                <div key={i} className="lux-card overflow-hidden h-[420px]">
                  <Skeleton type="image" className="h-52" />
                  <div className="p-6 space-y-4">
                    <Skeleton type="text" className="w-1/2" />
                    <Skeleton type="text" className="w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : projects.length === 0 ? (
            <EmptyState
              icon={LayoutDashboard}
              title="No Developments Assigned"
              description="Your investor account does not have active allocations yet. Contact your relationship manager for onboarding."
            />
          ) : (
            <div className={`grid grid-cols-1 ${projects.length >= 3 ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'} gap-6 items-stretch`}>
              {projects.map((project, index) => {
                const invAmount = Number(project.investment_amount) || 0;
                const sqft = Number(project.allotted_sqft) || 0;
                const marketRate = Number(project.market_price_per_sqft) || 0;
                const marketValue = sqft * marketRate;
                const completionPct = Number(project.completion_percentage) || 0;

                return (
                  <Reveal key={project.id} delay={index * 0.05} as="article" className="h-full">
                    <Link
                      to={`/project/${project.id}`}
                      className="group flex flex-col bg-white border border-rh-champagne/45 hover:border-[#0C2321]/50 rounded-sm overflow-hidden h-full transition-all duration-300 shadow-[0_2px_12px_-6px_rgba(12,35,33,0.08)]"
                    >
                      {/* Super Admin-managed Architectural Cover Image */}
                      <div className="relative h-56 shrink-0 overflow-hidden bg-redhill-sand">
                        <img
                          src={getAssetUrl(project.image_url, project.id)}
                          alt={project.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => { (e.target as HTMLImageElement).src = getAssetUrl(null, project.id); }}
                          className="w-full h-full object-cover img-zoom"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                        <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-xs rounded-full">
                          <StatusChip status={project.status} />
                        </div>
                        <div className="absolute bottom-4 left-5 right-5 text-white">
                          <p className="text-xs text-[#E8D8B9] flex items-center gap-1.5 mb-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {project.location}
                          </p>
                          <h3 className="font-serif text-2xl font-normal text-white group-hover:text-[#E8D8B9] transition-colors">
                            {project.name}
                          </h3>
                        </div>
                      </div>

                      {/* Investment Details */}
                      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-5">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="p-3.5 rounded-sm bg-[#FAF8F0] border border-rh-champagne/35">
                            <p className="text-[11px] uppercase tracking-[0.12em] text-[#66645B]">Investment Value</p>
                            <p className="font-sans text-lg font-medium text-rh-black tabular mt-1">
                              {invAmount > 0 ? formatCurrency(invAmount) : (project.contribution || 'N/A')}
                            </p>
                          </div>

                          <div className="p-3.5 rounded-sm bg-[#FAF8F0] border border-rh-champagne/35">
                            <p className="text-[11px] uppercase tracking-[0.12em] text-[#66645B]">Allotted Area</p>
                            <p className="font-sans text-lg font-medium text-rh-black tabular mt-1">
                              {sqft > 0 ? `${formatNumber(sqft)} sq.ft.` : 'N/A'}
                            </p>
                          </div>
                        </div>

                        {marketValue > 0 && (
                          <div className="flex items-center justify-between text-xs px-1 text-[#66645B]">
                            <span>Current Holding Valuation</span>
                            <span className="font-sans font-semibold text-[#0C2321] tabular">
                              {formatCurrency(marketValue)}
                            </span>
                          </div>
                        )}

                        <div className="space-y-4 pt-1">
                          <div>
                            <div className="flex justify-between text-xs text-[#66645B] mb-2">
                              <span className="uppercase tracking-[0.12em] text-[10px] font-medium">Construction Progress</span>
                              <span className="tabular font-semibold text-rh-black">{completionPct}%</span>
                            </div>
                            <div className="w-full bg-redhill-sand h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-[#0C2321] h-full rounded-full transition-all duration-700"
                                style={{ width: `${completionPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex justify-between items-center pt-3 border-t border-rh-champagne/30 text-xs font-medium text-[#0C2321]">
                            <span className="tracking-[0.04em]">View Details</span>
                            <ChevronRight className="w-4 h-4 text-[#C6A47E] group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </div>
                    </Link>
                  </Reveal>
                );
              })}
            </div>
          )}
        </section>

        {/* ============================================================== */}
        {/* 03 — COMPACT RECENT ACTIVITY                                   */}
        {/* ============================================================== */}
        <section id="recent-activity">
          <div className="bg-white border border-rh-champagne/45 rounded-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-rh-champagne/30">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-[#C6A47E]" />
                <h2 className="font-serif text-xl sm:text-2xl text-rh-black font-light">Recent Activity</h2>
                {unreadNotifications.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#0C2321] text-white text-[10px] font-medium tabular">
                    {unreadNotifications.length} new
                  </span>
                )}
              </div>
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllNotificationsRead}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-rh-champagne/50 hover:bg-[#FAF8F0] text-xs font-medium text-rh-black transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[#C6A47E]" />
                  Mark all read
                </button>
              )}
            </div>

            {allNotifications.length === 0 ? (
              <p className="text-xs text-[#66645B] py-3">No recent project updates or activity recorded.</p>
            ) : (
              <div className="divide-y divide-rh-champagne/25">
                {allNotifications.slice(0, 5).map((n) => {
                  const isUnread = !n.is_read || Number(n.is_read) === 0;
                  return (
                    <div key={n.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${isUnread ? 'bg-[#0C2321]' : 'bg-rh-champagne/60'}`} />
                        <div className="min-w-0">
                          <p className={`text-xs sm:text-sm truncate ${isUnread ? 'font-semibold text-rh-black' : 'font-normal text-rh-black'}`}>
                            {n.subject}
                          </p>
                          {(n.message || (!n.content_html?.includes('<') && n.content_html)) && (
                            <p className="text-xs text-[#66645B] mt-0.5 line-clamp-1">
                              {n.message || n.content_html}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 shrink-0 pl-4 sm:pl-0">
                        <span className="text-[11px] text-[#66645B] tabular">{formatDate(n.created_at)}</span>
                        {n.project_id && (
                          <Link
                            to={`/project/${n.project_id}`}
                            onClick={() => {
                              if (isUnread) {
                                apiFetch(`/api/investor/notifications/${n.id}/read`, { method: 'PATCH' })
                                  .then(() => queryClient.invalidateQueries({ queryKey: ['investor-notifications'] }))
                                  .catch(() => {});
                              }
                            }}
                            className="text-xs font-medium text-[#0C2321] hover:text-[#C6A47E] inline-flex items-center gap-1 transition-colors"
                          >
                            View <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ============================================================== */}
        {/* 04 — DEDICATED PROJECT DISCOVERY SECTION                       */}
        {/* ============================================================== */}
        {newProjects.length > 0 && (
          <section id="discover" aria-label="Project Discovery">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow text-[#C6A47E] mb-1">Project Discovery</p>
                <h2 className="font-serif text-2xl sm:text-3xl text-rh-black font-light">Explore New Launches</h2>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('explore')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0C2321] border border-rh-champagne/60 hover:border-[#0C2321] bg-white px-4 py-2 rounded-sm transition-colors cursor-pointer"
              >
                View All Developments ({newProjects.length})
                <ArrowUpRight className="w-3.5 h-3.5 text-[#C6A47E]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
              {newProjects.slice(0, 3).map((project) => (
                <article key={project.id} className="bg-white border border-rh-champagne/45 rounded-sm overflow-hidden flex flex-col justify-between hover:border-[#0C2321]/40 transition-colors">
                  <div className="relative h-44 bg-redhill-sand">
                    <img
                      src={getAssetUrl(project.image_url, project.id)}
                      alt={project.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => { (e.target as HTMLImageElement).src = getAssetUrl(null, project.id); }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <h3 className="font-serif text-lg font-normal truncate">{project.name}</h3>
                      <p className="text-xs text-white/80 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[#C6A47E]" />
                        {project.location}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#66645B]">{project.status}</span>
                    <button
                      type="button"
                      onClick={() => setViewMode('explore')}
                      className="inline-flex items-center gap-1.5 text-[#0C2321] font-medium hover:text-[#C6A47E] transition-colors cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#C6A47E]" />
                      Enquire
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ============================================================== */}
        {/* 03 — AUDITED CAPITAL LEDGER                                    */}
        {/* ============================================================== */}
        <section id="ledger">
          <Reveal className="lux-card p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-redhill-line">
              <div>
                <p className="eyebrow text-redhill-gold mb-1">03 — Capital Statements</p>
                <h2 className="font-serif text-2xl sm:text-3xl text-redhill-charcoal">
                  Audited Capital Ledger
                </h2>
              </div>

              {projects.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <div className="inline-flex items-center gap-1.5 bg-redhill-ivory border border-redhill-line rounded-md px-3 py-1.5">
                    <Filter className="w-3.5 h-3.5 text-redhill-gold" />
                    <select
                      aria-label="Filter ledger by development"
                      value={ledgerProjectFilter}
                      onChange={(e) => setLedgerProjectFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                      className="bg-transparent text-redhill-charcoal font-medium outline-none cursor-pointer"
                    >
                      <option value="all">All Developments</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="inline-flex items-center gap-1.5 bg-redhill-ivory border border-redhill-line rounded-md px-3 py-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-redhill-gold" />
                    <select
                      aria-label="Filter ledger by transaction type"
                      value={ledgerTypeFilter}
                      onChange={(e) => setLedgerTypeFilter(e.target.value)}
                      className="bg-transparent text-redhill-charcoal font-medium outline-none cursor-pointer"
                    >
                      <option value="all">All Entry Types</option>
                      <option value="initial_assignment">Initial Assignment</option>
                      <option value="additional_investment">Additional Allocation</option>
                      <option value="valuation_update">Valuation Update</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {allLedgerEntries.length === 0 ? (
              <div className="py-8 text-center text-sm text-redhill-muted bg-redhill-ivory border border-redhill-line rounded-md">
                No ledger entries recorded for the selected criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-lux">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Development</th>
                      <th>Transaction Type</th>
                      <th>Allotted Area</th>
                      <th>Entry Rate</th>
                      <th>Market Rate</th>
                      <th className="text-right">Capital Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allLedgerEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="font-mono text-xs text-redhill-muted whitespace-nowrap">
                          {formatDate(entry.transaction_date || entry.created_at)}
                        </td>
                        <td className="font-serif font-medium text-redhill-charcoal">
                          {entry.project_name || `Asset #${entry.project_id}`}
                        </td>
                        <td>
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-xs text-[10px] uppercase tracking-[0.14em] font-semibold bg-redhill-ivory border border-redhill-line text-redhill-charcoal">
                            {(entry.transaction_type || 'allocation').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="tabular font-medium text-redhill-charcoal">
                          {entry.allotted_sqft ? `${formatNumber(entry.allotted_sqft)} sqft` : '—'}
                        </td>
                        <td className="tabular text-redhill-muted">
                          {entry.price_at_investment ? `₹${formatNumber(entry.price_at_investment)}/sqft` : '—'}
                        </td>
                        <td className="tabular text-emerald-800 font-medium">
                          {entry.market_price_per_sqft ? `₹${formatNumber(entry.market_price_per_sqft)}/sqft` : '—'}
                        </td>
                        <td className="text-right tabular font-sans font-semibold text-redhill-charcoal">
                          {formatCurrency(entry.investment_amount || 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Reveal>
        </section>

        {/* ============================================================== */}
        {/* 04 — INVESTOR RELATIONS                                        */}
        {/* ============================================================== */}
        <section id="support">
          <InvestorRelationsDesk user={user} projects={projects} />
        </section>
      </div>
    </Layout>
  );
}
