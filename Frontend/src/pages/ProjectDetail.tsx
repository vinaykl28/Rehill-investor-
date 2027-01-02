import { useState, useEffect, useRef, FormEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Building2, MapPin, Calendar, CheckCircle2, Clock, AlertCircle,
  FileText, Image as ImageIcon, Video, Bell, ChevronLeft,
  Download, ExternalLink, LogOut, MessageCircle, Send, ChevronUp, ChevronRight, IndianRupee, Maximize2, X
} from 'lucide-react';
import { User, Project, Milestone, ProgressUpdate, Announcement, Query, LedgerEntry } from '../types';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import Skeleton from '../components/Skeleton';
import StatusChip from '../components/StatusChip';
import { HelpdeskMessageMenu, HelpdeskInlineEditor } from '../components/HelpdeskMessageMenu';
import { formatCurrency, formatDate, formatRelativeTime } from '../utils/formatters';
import { apiFetch } from '../api/client';
import { getAssetUrl } from '../config/env';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ProjectDetailProps {
  user: User;
  onLogout: () => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export default function ProjectDetail({ user, onLogout }: ProjectDetailProps) {
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<'progress' | 'docs' | 'media' | 'queries' | 'ledger'>('progress');
  const [selectedPhotoMonth, setSelectedPhotoMonth] = useState<number | 'all'>('all');
  const [selectedPhotoYear, setSelectedPhotoYear] = useState<number | 'all'>('all');
  const [newMessage, setNewMessage] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState<Milestone | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();
  const [reelIndex, setReelIndex] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; caption: string; date?: string } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { data, isLoading: loading } = useQuery<{
    project: Project;
    milestones: Milestone[];
    updates: ProgressUpdate[];
    announcements: Announcement[];
    queries: Query[];
  }>({
    queryKey: ['project', id],
    queryFn: async () => {
      const res = await apiFetch(`/api/investor/projects/${id}`);
      if (!res.ok) throw new Error('Failed to fetch project details');
      return res.json();
    },
    enabled: !!id,
  });

  const { data: payments = [], isLoading: loadingPayments } = useQuery<any[]>({
    queryKey: ['project-payments', id],
    queryFn: async () => {
      const res = await apiFetch(`/api/investor/payments/${id}`);
      if (!res.ok) throw new Error('Failed to fetch payments');
      return res.json();
    },
    enabled: !!id,
  });

  const { data: ledgerEntries = [] } = useQuery<LedgerEntry[]>({
    queryKey: ['investor-ledger', id],
    queryFn: async () => {
      const res = await apiFetch(`/api/investor/ledger/${id}`);
      if (!res.ok) throw new Error('Failed to fetch ledger');
      return res.json();
    },
    enabled: !!id,
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (message: string) => {
      const res = await apiFetch('/api/queries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: id, message }),
      });
      if (!res.ok) throw new Error('Failed to send message');
      return res.json();
    },
    onSuccess: () => {
      setNewMessage('');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
    onError: () => {
      // Handled by React Query error state
    }
  });

  const editMessageMutation = useMutation({
    mutationFn: async ({ msgId, message }: { msgId: number; message: string }) => {
      const res = await apiFetch(`/api/queries/${msgId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.trim() }),
      });
      if (!res.ok) throw new Error('Failed to update message');
      return res.json();
    },
    onSuccess: () => {
      setEditingMsgId(null);
      setEditingText('');
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    }
  });

  const deleteMessageMutation = useMutation({
    mutationFn: async (msgId: number) => {
      const res = await apiFetch(`/api/queries/${msgId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete message');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
    }
  });

  useEffect(() => {
    const handleScroll = () => setShowBackToTop(window.scrollY > 300);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (activeTab === 'queries') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTab, data?.queries]);

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || sendMessageMutation.isPending) return;
    sendMessageMutation.mutate(newMessage);
  };

  const sending = sendMessageMutation.isPending;

  const { project, milestones = [], updates = [], announcements = [], queries = [] } = data || ({} as any);

  const photoUpdatesForReel = (updates || []).filter((u: ProgressUpdate) => u.type === 'photo');
  const reelImages = [
    ...(project ? [{ url: getAssetUrl(project.image_url, project.id), caption: `${project.name} — ${project.location}` }] : []),
    ...photoUpdatesForReel.map((u: ProgressUpdate) => ({ url: getAssetUrl(u.url), caption: u.caption || `${project?.name || 'Site'} Progress` }))
  ];

  useEffect(() => {
    if (reduceMotion || reelImages.length <= 1) return;
    const timer = setInterval(() => {
      setReelIndex((prev) => (prev + 1) % reelImages.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [reduceMotion, reelImages.length]);

  if (loading) {
    return (
      <Layout user={user} onLogout={onLogout}>
        <div className="pb-20">
        <div className="relative py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <Skeleton type="text" className="w-1/3 mb-4" />
            <Skeleton type="text" className="w-2/3 h-12 mb-8" />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
              <div className="lg:col-span-2">
                <Skeleton type="image" className="h-64 rounded-2xl" />
              </div>
              <div>
                <Skeleton type="image" className="h-64 rounded-2xl" />
              </div>
            </div>
          </div>
        </div>
        </div>
      </Layout>
    );
  }

  if (!data || !project) return <div className="text-center py-20 text-redhill-charcoal">Project not found</div>;

  const docMilestones = (milestones || []).filter(m => m.category === 'documentation');
  const approvalMilestones = (milestones || []).filter(m => m.category === 'approval');
  const constructionMilestones = (milestones || []).filter(m => m.category === 'construction');

  const StatusBadge = ({ status }: { status: string }) => {
    switch (status) {
      case 'completed':
        return (
          <span className="flex items-center gap-1.5 text-emerald-700 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-3 h-3" /> Completed
          </span>
        );
      case 'in_progress':
        return (
          <span className="flex items-center gap-1.5 text-amber-700 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
            <Clock className="w-3 h-3" /> In Progress
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 text-redhill-muted bg-redhill-sand/70 border border-redhill-line px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
            <AlertCircle className="w-3 h-3" /> Pending
          </span>
        );
    }
  };

  return (
    <Layout user={user} onLogout={onLogout}>
      <div className="text-redhill-charcoal pb-20">
        
      {/* Navigation */}
      <div className="bg-white border-b border-redhill-line">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-4 pb-2">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-redhill-muted">
            <Link 
              to={['admin', 'super_admin', 'senior_admin', 'site_manager', 'financial_officer', 'marketing_manager', 'support_agent'].includes(user.role) ? '/admin' : '/dashboard'} 
              className="hover:text-redhill-charcoal transition-colors flex items-center gap-1 font-medium"
            >
              <ChevronLeft className="w-3.5 h-3.5 text-redhill-gold" />
              Dashboard
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
            <span className="text-redhill-charcoal font-medium truncate max-w-[240px] sm:max-w-xs">{project.name}</span>
          </div>
        </div>
      </div>

      {/* Hero Header */}
      <div className="relative py-5 sm:py-6 bg-white border-b border-redhill-line">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-6 h-px bg-redhill-gold" />
                  <span className="eyebrow text-redhill-gold">Boutique Residence Dossier · Bengaluru</span>
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-[2.35rem] font-serif text-redhill-charcoal tracking-tight leading-tight mb-2">{project.name}</h1>
                <div className="flex flex-wrap items-center gap-4 text-stone-600 text-xs sm:text-sm">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-redhill-gold" />
                    {project.location}
                  </div>
                  {project.investment_date && (
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-redhill-muted" />
                      Commenced: {formatDate(project.investment_date)}
                    </div>
                  )}
                  {updates.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-emerald-700" />
                      Last Update: {formatDate(updates[0].date)}
                    </div>
                  )}
                </div>
              </div>

              {/* Cinematic Movie-Style Architectural Showcase + Compact 3-Cell Summary */}
              {(() => {
                const activeSlide = reelImages[reelIndex % Math.max(1, reelImages.length)] || {
                  url: getAssetUrl(project.image_url, project.id),
                  caption: `${project.name} — ${project.location}`,
                };
                return (
                  <button
                    type="button"
                    onClick={() => setLightboxMedia(activeSlide)}
                    className="w-full relative rounded-lg overflow-hidden border border-redhill-line bg-redhill-ink h-[240px] sm:h-[290px] text-left group cursor-pointer block"
                  >
                    <AnimatePresence mode="sync">
                      <motion.img
                        key={activeSlide.url}
                        src={activeSlide.url}
                        alt={project.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = getAssetUrl(null, project.id);
                        }}
                        initial={{ opacity: 0.4, scale: 1.02 }}
                        animate={
                          reduceMotion
                            ? { opacity: 1, scale: 1 }
                            : {
                                opacity: 1,
                                scale: [1.02, 1.1, 1.05, 1.11, 1.02],
                                x: ['0%', '-1.6%', '1.2%', '-0.8%', '0%'],
                                y: ['0%', '-1.2%', '0.6%', '-0.6%', '0%'],
                              }
                        }
                        exit={{ opacity: 0 }}
                        transition={
                          reduceMotion
                            ? { duration: 0.4 }
                            : {
                                opacity: { duration: 1.1, ease: 'easeOut' },
                                scale: { duration: 24, repeat: Infinity, ease: 'easeInOut' },
                                x: { duration: 24, repeat: Infinity, ease: 'easeInOut' },
                                y: { duration: 24, repeat: Infinity, ease: 'easeInOut' },
                              }
                        }
                        className="absolute inset-0 w-full h-full object-cover will-change-transform"
                      />
                    </AnimatePresence>
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/10 pointer-events-none" />
                    <div className="absolute bottom-3.5 left-4 right-4 text-white flex items-end justify-between gap-3 z-10">
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-[0.18em] text-redhill-gold-soft font-medium">
                          {project.location} · Boutique High-Rise
                        </span>
                        <span className="text-xs sm:text-sm font-medium text-white/95 line-clamp-1">
                          {activeSlide.caption}
                        </span>
                      </div>
                      <span className="w-8 h-8 rounded-md bg-white/90 text-redhill-charcoal flex items-center justify-center shrink-0 group-hover:bg-white transition-colors">
                        <Maximize2 className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })()}

              <div className="bg-rh-soft-ivory border border-redhill-line rounded-xs grid grid-cols-3 divide-x divide-redhill-line">
                <div className="px-2.5 sm:px-4 py-2.5 sm:py-3">
                  <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.14em] text-redhill-muted truncate">Milestones</p>
                  <p className="font-serif text-sm sm:text-lg font-medium text-redhill-charcoal tabular mt-0.5 truncate">
                    {milestones.filter(m => m.status === 'completed').length}/{milestones.length}
                    <span className="text-[10px] sm:text-[11px] font-sans font-normal text-redhill-muted ml-1">Done</span>
                  </p>
                </div>
                <div className="px-2.5 sm:px-4 py-2.5 sm:py-3">
                  <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.14em] text-redhill-muted truncate">Approvals</p>
                  <p className="font-serif text-sm sm:text-lg font-medium text-redhill-charcoal tabular mt-0.5 truncate">
                    {docMilestones.length + approvalMilestones.length}
                    <span className="text-[10px] sm:text-[11px] font-sans font-normal text-redhill-muted ml-1">Filed</span>
                  </p>
                </div>
                <div className="px-2.5 sm:px-4 py-2.5 sm:py-3">
                  <p className="text-[9px] sm:text-[10px] uppercase tracking-[0.14em] text-redhill-muted truncate">Ledger</p>
                  <p className="font-serif text-sm sm:text-lg font-medium text-redhill-charcoal tabular mt-0.5 truncate">
                    {ledgerEntries.length}
                    <span className="text-[10px] sm:text-[11px] font-sans font-normal text-redhill-muted ml-1">Audited</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 lux-card p-5 sm:p-6 space-y-4">
              <div>
                <div className="flex justify-between items-baseline mb-2">
                  <span className="eyebrow text-redhill-muted">Overall Construction Progress</span>
                  <span className="font-serif text-2xl text-redhill-charcoal tracking-tight tabular">{project.completion_percentage}%</span>
                </div>
                <div className="w-full bg-redhill-sand h-1.5 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${project.completion_percentage}%` }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    className="bg-redhill-gold h-full rounded-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-white border border-redhill-line rounded-xs p-3">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-redhill-muted mb-1.5">Status</p>
                  <StatusChip status={project.status} />
                </div>
                <div className="bg-white border border-redhill-line rounded-xs p-3">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-redhill-muted mb-1">Investment</p>
                  <p className="font-serif text-base text-redhill-charcoal tabular">
                    {project.investment_amount ? formatCurrency(project.investment_amount) : (project.contribution || 'N/A')}
                  </p>
                </div>
                <div className="bg-white border border-redhill-line rounded-xs p-3">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-redhill-muted mb-1">Allotted Area</p>
                  <p className="font-serif text-base text-redhill-charcoal tabular">
                    {project.allotted_sqft ? `${project.allotted_sqft.toLocaleString('en-IN')} sqft` : 'N/A'}
                  </p>
                </div>
                <div className="bg-white border border-redhill-line rounded-xs p-3">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-redhill-muted mb-1">Buy Rate</p>
                  <p className="font-serif text-base text-redhill-charcoal tabular">
                    {project.price_at_investment ? `₹${project.price_at_investment.toLocaleString('en-IN')}/sqft` : 'N/A'}
                  </p>
                </div>
              </div>

              {project.market_price_per_sqft && project.allotted_sqft ? (
                <div className="p-4 bg-redhill-ink text-white rounded-xs space-y-2.5">
                  <div className="flex justify-between items-center text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.18em] text-white/60 mb-0.5">Prevailing Rate</p>
                      <p className="font-serif text-base text-redhill-gold-soft tabular">₹{project.market_price_per_sqft.toLocaleString('en-IN')}/sqft</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-[0.18em] text-white/60 mb-0.5">Current Value</p>
                      <p className="font-serif text-base text-redhill-gold-soft tabular">{formatCurrency(project.allotted_sqft * project.market_price_per_sqft)}</p>
                    </div>
                  </div>
                  
                  {project.investment_amount && project.investment_amount > 0 && (() => {
                    const gain = (project.allotted_sqft * project.market_price_per_sqft) - project.investment_amount;
                    const gainPct = ((gain / project.investment_amount) * 100).toFixed(1);
                    return (
                      <div className="flex justify-between items-center pt-2.5 border-t border-white/15 text-xs">
                        <span className="text-white/70">Net Capital Change</span>
                        <span className={`font-serif font-medium tabular ${gain >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {gain >= 0 ? '+' : ''}{formatCurrency(gain)}
                          <span className="ml-1 text-[11px] font-mono">
                            ({gain >= 0 ? '+' : ''}{gainPct}%)
                          </span>
                        </span>
                      </div>
                    );
                  })()}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs (Milestones | Receipts | Progress Photos | Documents | Help) */}
      <div className="bg-white/95 backdrop-blur-md border-b border-redhill-line sticky top-0 md:top-[76px] z-20">
        <div className="page-container">
          <div className="flex gap-4 sm:gap-8 overflow-x-auto scrollbar-hide">
            {[
              { id: 'progress', label: 'Milestones', labelFull: 'Milestones', icon: Clock, count: milestones.length },
              { id: 'ledger', label: 'Receipts', labelFull: 'Receipts & Ledger', icon: IndianRupee, count: ledgerEntries.length },
              { id: 'media', label: 'Progress Photos', labelFull: 'Progress Photos', icon: ImageIcon, count: updates.length },
              { id: 'docs', label: 'Documents', labelFull: 'Documents', icon: FileText, count: docMilestones.length + approvalMilestones.length },
              { id: 'queries', label: 'Help', labelFull: 'Help & Queries', icon: MessageCircle, count: queries.length },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 py-4 border-b-2 transition-all text-xs uppercase tracking-[0.12em] cursor-pointer whitespace-nowrap shrink-0",
                  activeTab === tab.id
                    ? "border-redhill-charcoal text-redhill-charcoal font-medium"
                    : "border-transparent text-redhill-muted hover:text-redhill-charcoal font-normal"
                )}
              >
                <tab.icon className={cn("w-3.5 h-3.5", activeTab === tab.id ? "text-redhill-gold" : "text-redhill-muted")} />
                <span className="hidden sm:inline">{tab.labelFull}</span>
                <span className="sm:hidden">{tab.label}</span>
                {tab.count > 0 && (
                  <span className={cn(
                    "ml-1 px-1.5 py-0.2 rounded-xs text-[10px] tabular font-medium",
                    activeTab === tab.id
                      ? "bg-redhill-sand text-redhill-charcoal border border-redhill-stone"
                      : "bg-redhill-ivory text-redhill-muted border border-redhill-line"
                  )}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-10">
        <AnimatePresence mode="wait">
          {activeTab === 'progress' && (
            <motion.div
              key="progress"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-12"
            >
              {/* Construction Milestones */}
              <section>
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-bold text-redhill-charcoal flex items-center gap-3 font-serif">
                    <Building2 className="text-redhill-red w-6 h-6" />
                    Construction Milestones
                  </h2>
                </div>

                <div className="space-y-4">
                  {constructionMilestones.map((m, idx) => (
                    <div key={m.id} className="lux-card lux-card-hover p-6">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="flex items-start gap-4">
                          <div className={cn(
                            "w-10 h-10 rounded-xs flex items-center justify-center shrink-0 font-semibold text-sm",
                            m.status === 'completed' ? "bg-emerald-500/10 text-emerald-700" :
                              m.status === 'in_progress' ? "bg-[#0F4A5A]/10 text-[#0F4A5A]" : "bg-redhill-sand/70 text-redhill-muted"
                          )}>
                            {idx + 1}
                          </div>
                          <div>
                            <h3 className="font-medium text-lg text-redhill-charcoal font-serif">{m.name}</h3>
                            <div className="flex flex-wrap gap-4 mt-1 text-sm text-redhill-muted">
                              {m.status === 'completed' ? (
                                <span className="flex items-center gap-1 text-emerald-700 font-semibold uppercase tracking-wider text-[10px]">
                                  <CheckCircle2 className="w-3 h-3" /> Completed
                                </span>
                              ) : (
                                <>
                                  <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-[#0C2321]" /> Start: {m.start_date || 'TBA'}</span>
                                  <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-[#0F4A5A]" /> Expected: {m.expected_completion || 'TBA'}</span>
                                </>
                              )}
                              {m.actual_completion && (
                                <span className="flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3 h-3" /> Actual: {m.actual_completion}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-3 w-full md:w-64">
                          <div className="flex justify-between w-full text-sm mb-1">
                            <StatusBadge status={m.status} />
                            <span className="font-semibold text-redhill-charcoal tabular">{m.completion_percentage}%</span>
                          </div>
                          <div className="w-full bg-redhill-sand/70 h-1.5 rounded-none overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${m.completion_percentage}%` }}
                              className={cn(
                                "h-full rounded-none",
                                m.status === 'completed' ? "bg-emerald-700" : "bg-[#0C2321]"
                              )}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Announcements */}
              <section className="lux-card p-6 sm:p-8">
                <h2 className="text-2xl font-light text-redhill-charcoal mb-6 flex items-center gap-3 font-serif">
                  <Bell className="text-[#0C2321] w-5 h-5" />
                  Latest Announcements
                </h2>
                <div className="space-y-4">
                  {(() => {
                    const oneWeekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
                    const recentAnnouncements = announcements.filter(a => {
                      const ts = new Date(a.date).getTime();
                      return Number.isFinite(ts) && ts >= oneWeekAgoMs;
                    });
                    return recentAnnouncements.length > 0 ? recentAnnouncements.map(a => (
                      <div key={a.id} className="border-l-2 border-[#0C2321] pl-5 py-3 bg-[#FAF8F0]">
                        <p className="text-[10px] font-bold text-stone-500 uppercase tracking-widest mb-1">
                          {new Date(a.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </p>
                        <h3 className="font-bold text-lg text-redhill-charcoal mb-2 font-serif">{a.title}</h3>
                        <p className="text-stone-700 text-sm leading-relaxed">{a.content}</p>
                      </div>
                    )) : (
                      <p className="text-stone-500 italic text-sm">No announcements from the past 7 days.</p>
                    );
                  })()}
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'docs' && (
            <motion.div
              key="docs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-10"
            >
              {/* Documentation Stage */}
              <section className="lux-card p-6 sm:p-8">
                <h2 className="text-xl font-bold text-redhill-charcoal mb-8 flex items-center gap-3 font-serif">
                  <FileText className="text-redhill-red" />
                  Documentation Stage
                </h2>
                <div className="space-y-4">
                  {docMilestones.map(m => (
                    <div key={m.id} className="flex items-center justify-between p-4 bg-[#FBF9F5] rounded-xl border border-redhill-line">
                      <div className="flex items-center gap-4">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                          m.status === 'completed' ? "bg-emerald-500/10 text-emerald-700" : "bg-redhill-sand/70 text-stone-500"
                        )}>
                          {m.status === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                        </div>
                        <span className="font-bold text-redhill-charcoal text-sm font-serif">{m.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={m.status} />
                        {m.doc_url && (
                          <a
                            href={m.doc_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-redhill-sand/70 hover:bg-redhill-red hover:text-white text-stone-700 rounded-lg transition-all text-xs font-bold border border-redhill-line"
                          >
                            <Download className="w-3 h-3" />
                            Download
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Approval Stage */}
              <section className="lux-card p-6 sm:p-8">
                <h2 className="text-xl font-bold text-redhill-charcoal mb-8 flex items-center gap-3 font-serif">
                  <CheckCircle2 className="text-redhill-red" />
                  Approval Stage
                </h2>
                <div className="space-y-4">
                  {approvalMilestones.map(m => (
                    <div key={m.id} className="flex items-center justify-between p-4 bg-[#FBF9F5] rounded-xl border border-redhill-line">
                      <div className="flex items-center gap-4">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                          m.status === 'completed' ? "bg-emerald-500/10 text-emerald-700" : "bg-redhill-sand/70 text-stone-500"
                        )}>
                          {m.status === 'completed' ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                        </div>
                        <span className="font-bold text-redhill-charcoal text-sm font-serif">{m.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={m.status} />
                        {m.doc_url && (
                          <a
                            href={m.doc_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-redhill-sand/70 hover:bg-redhill-red hover:text-white text-stone-700 rounded-lg transition-all text-xs font-bold border border-redhill-line"
                          >
                            <ExternalLink className="w-3 h-3" />
                            View Plan
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'media' && (() => {
            const currentYear = new Date().getFullYear();
            const yearSet = new Set<number>([currentYear, currentYear - 1]);
            updates.forEach((u) => {
              const d = new Date(u.date);
              if (!isNaN(d.getTime())) yearSet.add(d.getFullYear());
            });
            const availableYears = Array.from(yearSet).sort((a, b) => b - a);

            const filteredUpdates = updates
              .filter((u) => {
                const d = new Date(u.date);
                if (isNaN(d.getTime())) return true;
                if (selectedPhotoMonth !== 'all' && d.getMonth() !== selectedPhotoMonth) return false;
                if (selectedPhotoYear !== 'all' && d.getFullYear() !== selectedPhotoYear) return false;
                return true;
              })
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            // Group filtered updates chronologically by Month & Year (e.g., "Oct 2026")
            const monthGroups: {
              key: string;
              label: string;
              fullLabel: string;
              items: ProgressUpdate[];
            }[] = [];

            filteredUpdates.forEach((u) => {
              const d = new Date(u.date);
              const valid = !isNaN(d.getTime());
              const mIdx = valid ? d.getMonth() : new Date().getMonth();
              const yr = valid ? d.getFullYear() : currentYear;
              const key = `${yr}-${String(mIdx + 1).padStart(2, '0')}`;
              const label = `${SHORT_MONTH_NAMES[mIdx]} ${yr}`;
              const fullLabel = `${MONTH_NAMES[mIdx]} ${yr}`;

              let grp = monthGroups.find((g) => g.key === key);
              if (!grp) {
                grp = { key, label, fullLabel, items: [] };
                monthGroups.push(grp);
              }
              grp.items.push(u);
            });

            return (
              <motion.div
                key="media"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-12"
              >
                {/* Progress Photos by Month & Year Section */}
                <section className="bg-white rounded-2xl p-5 sm:p-8 border border-redhill-line shadow-sm space-y-7">
                  {/* Top Filter Bar: Month Dropdown, Year Dropdown & Reset Button */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-redhill-line">
                    <div className="flex items-center gap-5 sm:gap-7">
                      <div className="relative">
                        <label htmlFor="photo-month-filter" className="sr-only">Select Month</label>
                        <select
                          id="photo-month-filter"
                          value={selectedPhotoMonth}
                          onChange={(e) =>
                            setSelectedPhotoMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
                          }
                          className="bg-transparent border-b-2 border-redhill-stone focus:border-redhill-red pb-1.5 pr-6 text-sm sm:text-base font-semibold text-redhill-charcoal outline-none cursor-pointer transition-colors"
                        >
                          <option value="all">All Months</option>
                          {MONTH_NAMES.map((mName, idx) => (
                            <option key={mName} value={idx}>
                              {mName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="relative">
                        <label htmlFor="photo-year-filter" className="sr-only">Select Year</label>
                        <select
                          id="photo-year-filter"
                          value={selectedPhotoYear}
                          onChange={(e) =>
                            setSelectedPhotoYear(e.target.value === 'all' ? 'all' : Number(e.target.value))
                          }
                          className="bg-transparent border-b-2 border-redhill-stone focus:border-redhill-red pb-1.5 pr-6 text-sm sm:text-base font-semibold text-redhill-charcoal outline-none cursor-pointer transition-colors"
                        >
                          <option value="all">All Years</option>
                          {availableYears.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPhotoMonth('all');
                        setSelectedPhotoYear('all');
                      }}
                      className="px-4 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-redhill-red border border-redhill-red/40 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  {/* Chronological Month Groups */}
                  {monthGroups.length === 0 ? (
                    <div className="py-14 text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-redhill-ivory border border-redhill-line flex items-center justify-center mx-auto text-redhill-muted">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                      <h3 className="font-serif text-base font-semibold text-redhill-charcoal">
                        No progress photos found for this period
                      </h3>
                      <p className="text-xs text-redhill-muted max-w-sm mx-auto">
                        {updates.length === 0
                          ? 'Site progress photographs uploaded by the project team will automatically appear here grouped by month.'
                          : 'Try selecting a different month or click Reset to view all uploaded progress photos.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-10">
                      {monthGroups.map((group) => (
                        <div key={group.key} className="space-y-4">
                          <div>
                            <h3 className="text-lg sm:text-xl font-bold text-redhill-charcoal tracking-tight">
                              {group.label}
                            </h3>
                            <p className="text-xs sm:text-sm text-redhill-muted mt-0.5">
                              {group.label} &bull; {group.items.length} {group.items.length === 1 ? 'Photo' : 'Photos'}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                            {group.items.map((update) => (
                              <div
                                key={update.id}
                                className="group relative aspect-square rounded-xl overflow-hidden bg-redhill-sand border border-redhill-line shadow-xs"
                              >
                                {update.type === 'video' ? (
                                  update.url ? (
                                    <video
                                      src={update.url}
                                      controls
                                      preload="metadata"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                      <Video className="w-10 h-10 text-stone-400" />
                                    </div>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightboxMedia({
                                        url: getAssetUrl(update.url, update.id),
                                        caption: update.caption || `${project.name} — ${group.fullLabel}`,
                                        date: new Date(update.date).toLocaleDateString('en-IN', {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric',
                                        }),
                                      })
                                    }
                                    aria-label={`View photo: ${update.caption || group.label}`}
                                    className="w-full h-full block text-left cursor-pointer relative"
                                  >
                                    <img
                                      src={getAssetUrl(update.url, update.id)}
                                      alt={update.caption || group.label}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src = getAssetUrl(null, update.id);
                                      }}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-3">
                                      {update.caption && (
                                        <p className="text-xs text-white font-medium line-clamp-2">
                                          {update.caption}
                                        </p>
                                      )}
                                      <span className="text-[10px] text-white/80 font-mono mt-0.5">
                                        {new Date(update.date).toLocaleDateString('en-IN', {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric',
                                        })}
                                      </span>
                                    </div>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </motion.div>
            );
          })()}

          {activeTab === 'queries' && (
            <motion.div
              key="queries"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl mx-auto"
            >
              {/* Executive Support Desk Conversation Console */}
              <div className="h-[600px] sm:h-[640px] flex flex-col bg-white rounded-2xl border border-redhill-line shadow-xl overflow-hidden">
                {/* Support Desk Header */}
                <div className="p-4 sm:p-5 border-b border-redhill-line bg-redhill-sand/70 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 bg-redhill-red rounded-2xl flex items-center justify-center text-white shrink-0 shadow-lg border border-white/10">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-redhill-charcoal text-base font-serif">Redhill Executive Support Desk</h2>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                          <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full" />
                          Online
                        </span>
                      </div>
                      <p className="text-xs text-redhill-muted mt-0.5">
                        Direct inquiries for {project.name} &bull; Typical reply within a few hours
                      </p>
                    </div>
                  </div>
                </div>

                {/* Chat Message Stream */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 bg-redhill-ivory">
                  {/* Pinned Concierge Advisory Welcome Card */}
                  <div className="bg-white border border-redhill-line rounded-xl p-4 shadow-xs flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-lg bg-redhill-sand flex items-center justify-center text-redhill-gold shrink-0 mt-0.5">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-redhill-charcoal uppercase tracking-wider text-[10px]">
                          Redhill Concierge Desk · {project.name}
                        </span>
                        <span className="text-[10px] text-redhill-muted font-mono">Pinned Advisory</span>
                      </div>
                      <p className="text-redhill-muted leading-relaxed">
                        Welcome to your private executive channel for <strong className="text-redhill-charcoal">{project.name}</strong> ({project.location}). Messages sent here are routed directly to your assigned Relationship Manager and Site Engineering Lead.
                      </p>
                    </div>
                  </div>

                  {queries.length > 0 ? queries.map((q) => {
                    const isInvestor = q.sender_role === 'investor';
                    return (
                      <div
                        key={q.id}
                        className={cn(
                          "flex flex-col w-full group",
                          isInvestor ? "items-end" : "items-start"
                        )}
                      >
                        {/* Sender Info Tag */}
                        <div className={cn(
                          "flex items-center gap-2 mb-1 px-1",
                          isInvestor ? "flex-row-reverse" : "flex-row"
                        )}>
                          <span className={cn(
                            "text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border shadow-sm",
                            isInvestor
                              ? "bg-redhill-sand text-stone-700 border-redhill-line"
                              : "bg-redhill-red/20 text-red-700 border-red-500/30"
                          )}>
                            {isInvestor ? 'You (Investor)' : 'Redhill Support'}
                          </span>
                          <span className="text-[10px] text-redhill-muted font-mono">
                            {formatRelativeTime(q.created_at)}
                          </span>
                        </div>

                        {/* Message Bubble */}
                        <div className={cn(
                          "relative p-4 max-w-[85%] sm:max-w-[75%] text-sm leading-relaxed shadow-sm break-words whitespace-pre-wrap transition-all",
                          isInvestor
                            ? "bg-redhill-charcoal text-white rounded-2xl rounded-tr-none border border-redhill-charcoal"
                            : "bg-white text-redhill-charcoal border border-redhill-line rounded-2xl rounded-tl-none"
                        )}>
                          {editingMsgId === q.id ? (
                            <HelpdeskInlineEditor
                              value={editingText}
                              onChange={setEditingText}
                              saving={editMessageMutation.isPending}
                              onCancel={() => { setEditingMsgId(null); setEditingText(''); }}
                              onSave={() => {
                                if (editingText.trim()) editMessageMutation.mutate({ msgId: q.id, message: editingText });
                              }}
                            />
                          ) : (
                            <div className="flex items-start gap-2">
                              <p className={cn("text-[13px] sm:text-sm font-normal flex-1", isInvestor ? "text-white" : "text-redhill-charcoal")}>{q.message}</p>
                              {isInvestor && (
                                <HelpdeskMessageMenu
                                  disabled={deleteMessageMutation.isPending}
                                  onEdit={() => {
                                    setEditingMsgId(q.id);
                                    setEditingText(q.message);
                                  }}
                                  onDelete={() => deleteMessageMutation.mutate(q.id)}
                                />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }) : (
                    <div className="py-12 flex flex-col items-center justify-center text-center px-6">
                      <div className="w-12 h-12 bg-redhill-sand/70 rounded-2xl flex items-center justify-center mb-3 border border-redhill-line">
                        <MessageCircle className="w-6 h-6 text-redhill-muted" />
                      </div>
                      <h3 className="font-bold text-redhill-charcoal text-sm mb-1 font-serif">No inquiries posted yet</h3>
                      <p className="text-xs text-redhill-muted max-w-sm">Have a question regarding construction progress, payment receipts, or allotment details? Submit a query below.</p>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Input Form */}
                <form onSubmit={handleSendMessage} className="p-4 bg-redhill-sand/70 border-t border-redhill-line flex items-center gap-3 shrink-0">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="Ask a question regarding this boutique residence..."
                    className="flex-1 bg-white border border-redhill-line rounded-none px-4 py-3 text-sm text-redhill-charcoal placeholder-stone-400 focus:outline-none focus:border-[#0C2321] transition-colors"
                    disabled={sending}
                  />
                  <button
                    type="submit"
                    disabled={sending || !newMessage.trim()}
                    className="bg-[#0C2321] hover:bg-[#133330] disabled:opacity-40 disabled:cursor-not-allowed text-rh-ivory px-6 py-3 rounded-none text-xs font-medium uppercase tracking-[0.14em] flex items-center gap-2 transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {sending ? 'Sending...' : 'Send'}
                    </span>
                  </button>
                </form>
              </div>
            </motion.div>
          )}

          {activeTab === 'ledger' && (
            <motion.div
              key="ledger"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left 4 Columns: Capital Account Summary */}
              <aside className="lg:col-span-4 space-y-5">
                <div className="lux-card p-6 space-y-4">
                  <div className="pb-3 border-b border-redhill-line">
                    <span className="eyebrow text-redhill-gold">Folio Summary</span>
                    <h3 className="font-serif text-lg font-bold text-redhill-charcoal mt-0.5">{project.name}</h3>
                    <p className="text-xs text-redhill-muted mt-0.5">{project.location}</p>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between py-2 border-b border-redhill-line/70">
                      <span className="text-redhill-muted">Committed Capital</span>
                      <span className="font-semibold text-redhill-charcoal tabular">
                        {project.investment_amount ? formatCurrency(project.investment_amount) : 'N/A'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-redhill-line/70">
                      <span className="text-redhill-muted">Allotted Area</span>
                      <span className="font-semibold text-redhill-charcoal tabular">
                        {project.allotted_sqft ? `${project.allotted_sqft.toLocaleString('en-IN')} sqft` : 'N/A'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-redhill-line/70">
                      <span className="text-redhill-muted">Entry Buy Rate</span>
                      <span className="font-semibold text-redhill-charcoal tabular">
                        {project.price_at_investment ? `₹${project.price_at_investment.toLocaleString('en-IN')}/sqft` : 'N/A'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span className="text-redhill-muted">Prevailing Market Rate</span>
                      <span className="font-semibold text-emerald-700 tabular">
                        {project.market_price_per_sqft ? `₹${project.market_price_per_sqft.toLocaleString('en-IN')}/sqft` : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              </aside>

              {/* Right 8 Columns: Investment Ledger Section */}
              <div className="lg:col-span-8 bg-white rounded-2xl border border-redhill-line overflow-hidden shadow-sm">
                <div className="p-4 sm:p-6 border-b border-redhill-line bg-redhill-sand/70 flex items-center justify-between">
                  <h3 className="font-bold text-redhill-charcoal flex items-center gap-2 text-sm sm:text-base">
                    <IndianRupee className="w-5 h-5 text-redhill-red" />
                    Investment Ledger
                  </h3>
                  <span className="text-[10px] font-bold text-redhill-muted px-2 py-0.5 bg-redhill-sand rounded">{ledgerEntries.length} entries</span>
                </div>
                <div className="divide-y divide-redhill-line">
                  {ledgerEntries.length === 0 ? (
                    <div className="p-8 sm:p-12 text-center">
                      <div className="w-14 h-14 bg-redhill-sand/70 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-redhill-line">
                        <IndianRupee className="w-7 h-7 text-redhill-muted" />
                      </div>
                      <p className="text-sm text-redhill-muted font-bold">No investment transactions recorded yet.</p>
                      <p className="text-xs text-stone-500 mt-1">Your investment history will appear here once assigned.</p>
                    </div>
                  ) : (
                    ledgerEntries.map((entry: LedgerEntry) => (
                      <div key={entry.id} className="p-4 sm:p-5 hover:bg-[#FBF9F5] transition-colors">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div className="flex gap-3 sm:gap-4 min-w-0">
                            <div className={cn(
                              "w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0",
                              entry.transaction_type === 'initial_assignment'
                                ? "bg-blue-500/10 text-blue-700"
                                : "bg-emerald-500/10 text-emerald-700"
                            )}>
                              <IndianRupee className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className={cn(
                                  "px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border",
                                  entry.transaction_type === 'initial_assignment'
                                    ? "bg-blue-500/15 text-blue-700 border-blue-500/30"
                                    : "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                                )}>
                                  {entry.transaction_type === 'initial_assignment' ? 'Initial Assignment' : 'Sub Investment'}
                                </span>
                              </div>
                              {entry.note && <p className="text-xs sm:text-sm text-stone-700 truncate">{entry.note}</p>}
                              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-[10px] sm:text-xs text-stone-500">
                                <span>Amount: <span className="text-redhill-charcoal font-bold">{formatCurrency(entry.investment_amount)}</span></span>
                                <span>Area: <span className="text-redhill-charcoal font-bold">{entry.allotted_sqft?.toLocaleString('en-IN')} sqft</span></span>
                                {entry.price_at_investment > 0 && (
                                  <span>Rate: <span className="text-redhill-charcoal font-bold">₹{entry.price_at_investment?.toLocaleString('en-IN')}/sqft</span></span>
                                )}
                              </div>
                              <p className="text-[10px] text-stone-500 mt-1">{formatDate(entry.transaction_date || entry.created_at)}</p>
                            </div>
                          </div>
                          <div className="text-left sm:text-right shrink-0 pl-13 sm:pl-0">
                            <p className="text-base sm:text-lg font-bold text-redhill-charcoal">{formatCurrency(entry.investment_amount)}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Accessible Image Lightbox Viewer */}
      <AnimatePresence>
        {lightboxMedia && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={lightboxMedia.caption}
          >
            <motion.div
              className="fixed inset-0 bg-redhill-ink/85 backdrop-blur-xs"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxMedia(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="relative z-10 max-w-5xl w-full bg-white rounded-xl overflow-hidden border border-redhill-line shadow-2xl"
            >
              <div className="px-5 py-3.5 border-b border-redhill-line bg-redhill-ivory flex items-center justify-between gap-4">
                <div>
                  {lightboxMedia.date && (
                    <span className="eyebrow text-redhill-gold block">{lightboxMedia.date}</span>
                  )}
                  <p className="text-sm font-semibold text-redhill-charcoal">{lightboxMedia.caption}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxMedia(null)}
                  aria-label="Close image viewer"
                  className="w-9 h-9 rounded-md inline-flex items-center justify-center text-redhill-muted hover:text-redhill-charcoal hover:bg-redhill-sand transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="bg-redhill-ink max-h-[78vh] flex items-center justify-center overflow-hidden">
                <img
                  src={lightboxMedia.url}
                  alt={lightboxMedia.caption}
                  className="max-h-[78vh] w-auto object-contain"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Back to Top Button */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-8 right-8 z-40 w-12 h-12 bg-redhill-sand-deep backdrop-blur-xl border border-redhill-line rounded-full flex items-center justify-center text-redhill-muted hover:text-redhill-charcoal hover:border-redhill-red/40 shadow-[0_8px_30px_rgba(0,0,0,0.4)] transition-colors cursor-pointer"
            title="Back to top"
          >
            <ChevronUp className="w-5 h-5" />
          </motion.button>
        )}
      </AnimatePresence>
      </div>
    </Layout>
  );
}

function TrendingUpIndicator() {
  return (
    <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
      <svg className="w-4 h-4 text-emerald-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    </div>
  );
}
