import { useState, FormEvent, ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  FileText,
  Paperclip,
  CheckCircle2,
  RotateCcw,
  ArrowLeft,
  Clock,
  AlertCircle,
  ExternalLink,
  X,
} from 'lucide-react';
import { Project, User } from '../types';
import { apiFetch } from '../api/client';
import { formatDate } from '../utils/formatters';
import { getAssetUrl } from '../config/env';
import Modal from './Modal';
import EmptyState from './EmptyState';

export interface TicketRecord {
  id: number;
  ticket_number: string;
  user_id: number;
  project_id?: number | null;
  project_name?: string | null;
  project_location?: string | null;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'under_review' | 'resolved' | 'reopened';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assigned_to_name?: string | null;
  latest_response?: string | null;
  latest_activity_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketActivity {
  id: number;
  ticket_id: number;
  actor_id?: number | null;
  actor_name?: string | null;
  actor_role?: string | null;
  activity_type: string;
  message?: string | null;
  attachment_url?: string | null;
  attachment_name?: string | null;
  is_internal?: number;
  created_at: string;
}

const CATEGORIES = [
  'Investment & Capital',
  'Construction & Milestones',
  'Documentation & Legal',
  'Site Visit',
  'Account & Access',
  'General',
];

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    open: 'bg-[#FAF8F0] text-[#0C2321] border-[#0C2321]/30',
    under_review: 'bg-[#0F4A5A]/10 text-[#0F4A5A] border-[#0F4A5A]/30',
    resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    reopened: 'bg-amber-50 text-amber-800 border-amber-200',
  };
  const labels: Record<string, string> = {
    open: 'Open',
    under_review: 'Under Review',
    resolved: 'Resolved',
    reopened: 'Reopened',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] border ${styles[status] || styles.open}`}>
      {labels[status] || status}
    </span>
  );
}

interface InvestorRelationsDeskProps {
  user: User;
  projects?: Project[];
  projectId?: number;
  projectName?: string;
}

export default function InvestorRelationsDesk({
  user,
  projects = [],
  projectId,
  projectName,
}: InvestorRelationsDeskProps) {
  const queryClient = useQueryClient();
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [raiseOpen, setRaiseOpen] = useState(false);

  // Raise Query form state
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId ? String(projectId) : '');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Clarification state
  const [clarification, setClarification] = useState('');
  const [clarifyAttachmentUrl, setClarifyAttachmentUrl] = useState('');
  const [clarifyAttachmentName, setClarifyAttachmentName] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const queryUrl = projectId ? `/api/investor/tickets?projectId=${projectId}` : '/api/investor/tickets';

  const { data, isLoading } = useQuery<{
    tickets: TicketRecord[];
    summary: { total: number; open: number; under_review: number; resolved: number };
  }>({
    queryKey: ['investor-tickets', projectId || 'all'],
    queryFn: async () => {
      const res = await apiFetch(queryUrl);
      if (!res.ok) throw new Error('Failed to load queries');
      return res.json();
    },
  });

  const { data: detailData, isLoading: loadingDetail } = useQuery<{
    ticket: TicketRecord;
    activities: TicketActivity[];
  }>({
    queryKey: ['investor-ticket-detail', selectedTicketId],
    enabled: selectedTicketId !== null,
    queryFn: async () => {
      const res = await apiFetch(`/api/investor/tickets/${selectedTicketId}`);
      if (!res.ok) throw new Error('Failed to load ticket');
      return res.json();
    },
  });

  const tickets = data?.tickets || [];
  const summary = data?.summary || { total: 0, open: 0, under_review: 0, resolved: 0 };

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    onSuccess: (url: string, name: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch('/api/tickets/upload', { method: 'POST', body: fd });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resData.error || 'Upload failed');
      onSuccess(resData.url, resData.filename || file.name);
    } catch (err: any) {
      setFormError(err?.message || 'File upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleRaiseTicket = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!subject.trim() || !description.trim()) {
      setFormError('Please provide both a subject and a detailed description.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/investor/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: selectedProjectId ? Number(selectedProjectId) : projectId || null,
          category,
          subject: subject.trim(),
          description: description.trim(),
          attachment_url: attachmentUrl || null,
          attachment_name: attachmentName || null,
        }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resData.error || 'Failed to submit query');

      setSubject('');
      setDescription('');
      setAttachmentUrl('');
      setAttachmentName('');
      setRaiseOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['investor-tickets'] });
      if (resData.id) setSelectedTicketId(resData.id);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to submit query');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddClarification = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicketId || !clarification.trim()) return;
    setActionLoading(true);
    try {
      const res = await apiFetch(`/api/investor/tickets/${selectedTicketId}/clarify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clarification.trim(),
          attachment_url: clarifyAttachmentUrl || null,
          attachment_name: clarifyAttachmentName || null,
        }),
      });
      if (res.ok) {
        setClarification('');
        setClarifyAttachmentUrl('');
        setClarifyAttachmentName('');
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['investor-ticket-detail', selectedTicketId] }),
          queryClient.invalidateQueries({ queryKey: ['investor-tickets'] }),
        ]);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcceptResolution = async () => {
    if (!selectedTicketId) return;
    setActionLoading(true);
    try {
      const res = await apiFetch(`/api/investor/tickets/${selectedTicketId}/resolve`, { method: 'POST' });
      if (res.ok) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['investor-ticket-detail', selectedTicketId] }),
          queryClient.invalidateQueries({ queryKey: ['investor-tickets'] }),
        ]);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleReopenTicket = async () => {
    if (!selectedTicketId) return;
    setActionLoading(true);
    try {
      const res = await apiFetch(`/api/investor/tickets/${selectedTicketId}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Reopened by investor for additional follow-up.' }),
      });
      if (res.ok) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['investor-ticket-detail', selectedTicketId] }),
          queryClient.invalidateQueries({ queryKey: ['investor-tickets'] }),
        ]);
      }
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================================================
  // TICKET DETAIL & ACTIVITY TIMELINE VIEW
  // =====================================================================
  if (selectedTicketId !== null) {
    const ticket = detailData?.ticket;
    const activities = detailData?.activities || [];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedTicketId(null)}
            className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#0C2321] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to All Queries
          </button>

          {ticket && (
            <div className="flex flex-wrap items-center gap-2">
              {ticket.status !== 'resolved' ? (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleAcceptResolution}
                  className="btn-secondary py-2 px-4 text-[11px]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  Accept Resolution
                </button>
              ) : (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleReopenTicket}
                  className="btn-secondary py-2 px-4 text-[11px]"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#0C2321]" />
                  Reopen Ticket
                </button>
              )}
            </div>
          )}
        </div>

        {loadingDetail || !ticket ? (
          <div className="lux-card p-8 text-sm text-redhill-muted">Loading ticket timeline…</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Activity Timeline */}
            <div className="lg:col-span-8 lux-card p-6 sm:p-8 space-y-6">
              <div className="border-b border-redhill-line pb-5">
                <div className="flex flex-wrap items-center gap-3 mb-2">
                  <span className="font-mono text-xs font-semibold text-[#0C2321] bg-[#FAF8F0] border border-redhill-line px-2.5 py-1">
                    {ticket.ticket_number}
                  </span>
                  <StatusBadge status={ticket.status} />
                  <span className="text-xs text-redhill-muted">{ticket.category}</span>
                </div>
                <h3 className="font-serif text-2xl font-light text-rh-black">{ticket.subject}</h3>
              </div>

              {/* Chronological Activity Timeline */}
              <ol className="relative border-l border-rh-champagne/60 ml-2.5 space-y-6 pl-6">
                {activities.map((act) => {
                  const isStaff = act.actor_role && act.actor_role !== 'investor';
                  const typeLabel: Record<string, string> = {
                    created: 'Query Submitted',
                    reply: 'Official Red Hill Response',
                    clarification: 'Investor Clarification',
                    status_change: 'Status Updated',
                    resolved: 'Ticket Resolved',
                    reopened: 'Ticket Reopened',
                  };
                  return (
                    <li key={act.id} className="relative">
                      <span
                        className={`absolute -left-[31px] top-1 w-2.5 h-2.5 border border-white ${
                          isStaff ? 'bg-[#0C2321]' : 'bg-rh-champagne'
                        }`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0C2321]">
                          {typeLabel[act.activity_type] || act.activity_type}
                        </span>
                        <span className="text-[11px] text-redhill-muted tabular">
                          {formatDate(act.created_at)} · {act.actor_name || (isStaff ? 'Red Hill Team' : user.name)}
                        </span>
                      </div>
                      {act.message && (
                        <div className={`p-4 border text-sm leading-relaxed whitespace-pre-wrap ${
                          isStaff ? 'bg-[#FAF8F0] border-rh-champagne/40 text-rh-black' : 'bg-white border-redhill-line text-rh-black/90'
                        }`}>
                          {act.message}
                        </div>
                      )}
                      {act.attachment_url && (
                        <a
                          href={getAssetUrl(act.attachment_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#0C2321] hover:underline"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{act.attachment_name || 'View Attachment'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ol>

              {/* Add Clarification Form */}
              <form onSubmit={handleAddClarification} className="pt-6 border-t border-redhill-line space-y-3">
                <label className="field-label">Add Clarification or Supporting Note</label>
                <textarea
                  rows={3}
                  value={clarification}
                  onChange={(e) => setClarification(e.target.value)}
                  placeholder="Provide additional context or respond to the Investor Relations team…"
                  className="field resize-none"
                  disabled={actionLoading}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-redhill-muted hover:text-[#0C2321] cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{clarifyAttachmentName || (uploading ? 'Uploading…' : 'Attach Document')}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) =>
                        handleFileUpload(e, (url, name) => {
                          setClarifyAttachmentUrl(url);
                          setClarifyAttachmentName(name);
                        })
                      }
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={actionLoading || uploading || !clarification.trim()}
                    className="btn-primary py-2.5 px-6"
                  >
                    {actionLoading ? 'Submitting…' : 'Submit Clarification'}
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Metadata Sidebar */}
            <aside className="lg:col-span-4 lux-card p-6 h-fit space-y-4">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#0C2321] font-bold border-b border-redhill-line pb-3">
                Ticket Summary
              </p>
              <dl className="space-y-3 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-redhill-muted">Ticket ID</dt>
                  <dd className="font-mono font-semibold text-rh-black">{ticket.ticket_number}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-redhill-muted">Project</dt>
                  <dd className="font-medium text-rh-black text-right">{ticket.project_name || projectName || 'Portfolio'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-redhill-muted">Category</dt>
                  <dd className="font-medium text-rh-black text-right">{ticket.category}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-redhill-muted">Submitted</dt>
                  <dd className="text-rh-black tabular">{formatDate(ticket.created_at)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-redhill-muted">Assigned Desk</dt>
                  <dd className="text-rh-black">{ticket.assigned_to_name || 'Investor Relations'}</dd>
                </div>
              </dl>
            </aside>
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // INVESTOR RELATIONS OVERVIEW & QUERY LIST
  // =====================================================================
  return (
    <div className="space-y-6">
      {/* Header + Raise a Query CTA */}
      <div className="bg-[#FAF8F0] border border-rh-champagne/40 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#0C2321] font-bold">
            Investor Relations
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-light text-rh-black">
            Dedicated private client service &amp; query tracking.
          </h2>
          <p className="text-sm text-redhill-muted font-light">
            Raise formal inquiries regarding your capital ledger, milestones, documentation, or site visits. All official responses are recorded here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError('');
            setRaiseOpen(true);
          }}
          className="btn-primary py-3 px-6 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Raise a Query
        </button>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Total Queries', value: summary.total, icon: FileText },
          { label: 'Open', value: summary.open, icon: AlertCircle },
          { label: 'Under Review', value: summary.under_review, icon: Clock },
          { label: 'Resolved', value: summary.resolved, icon: CheckCircle2 },
        ].map((item) => (
          <div key={item.label} className="lux-card p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-redhill-muted font-medium">{item.label}</p>
              <p className="font-serif text-2xl sm:text-3xl text-rh-black font-light mt-1 tabular">{item.value}</p>
            </div>
            <item.icon className="w-4 h-4 text-[#0C2321]/70" />
          </div>
        ))}
      </div>

      {/* Previous Queries Table / Cards */}
      <div className="lux-card overflow-hidden">
        <div className="px-6 py-4 border-b border-redhill-line flex items-center justify-between bg-[#FAF8F0]">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#0C2321]">
            Submitted Queries
          </h3>
          <span className="text-xs text-redhill-muted tabular">{tickets.length} record(s)</span>
        </div>

        {isLoading ? (
          <div className="p-8 text-sm text-redhill-muted">Loading queries…</div>
        ) : tickets.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileText}
              title="No queries raised yet"
              description="Submit a formal inquiry to connect with the Red Hill Investor Relations desk."
              actionLabel="Raise a Query"
              onAction={() => setRaiseOpen(true)}
            />
          </div>
        ) : (
          <div className="divide-y divide-redhill-line">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTicketId(t.id)}
                className="w-full text-left px-6 py-4 hover:bg-[#FAF8F0] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-[#0C2321]">
                      {t.ticket_number}
                    </span>
                    <StatusBadge status={t.status} />
                    <span className="text-[11px] text-redhill-muted">{t.category}</span>
                    {t.project_name && (
                      <span className="text-[11px] text-redhill-muted">· {t.project_name}</span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-rh-black truncate">{t.subject}</p>
                  {t.latest_response && (
                    <p className="text-xs text-redhill-muted line-clamp-1">
                      Latest: {t.latest_response}
                    </p>
                  )}
                </div>
                <div className="shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1 text-xs">
                  <span className="text-redhill-muted tabular">{formatDate(t.created_at)}</span>
                  <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#0C2321]">
                    View Timeline →
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Raise a Query Modal */}
      <Modal isOpen={raiseOpen} onClose={() => setRaiseOpen(false)} title="Raise an Investor Query" maxWidth="max-w-xl">
        <form onSubmit={handleRaiseTicket} className="space-y-4">
          <div className="bg-[#FAF8F0] border border-redhill-line p-3.5 text-xs flex flex-wrap justify-between gap-2">
            <div>
              <span className="text-redhill-muted">Investor: </span>
              <span className="font-medium text-rh-black">{user.name}</span>
            </div>
            <div>
              <span className="text-redhill-muted">Email: </span>
              <span className="font-mono text-rh-black">{user.email}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="field"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {!projectId && (
              <div>
                <label className="field-label">Associated Project</label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="field"
                >
                  <option value="">General Portfolio</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="field-label">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your inquiry"
              className="field"
              required
            />
          </div>

          <div>
            <label className="field-label">Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Please include relevant dates, allotment details, or questions…"
              className="field resize-none"
              required
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-redhill-muted hover:text-[#0C2321] cursor-pointer">
              <Paperclip className="w-4 h-4" />
              <span>{attachmentName || (uploading ? 'Uploading…' : 'Optional Attachment (PDF, Image, Doc)')}</span>
              <input
                type="file"
                className="hidden"
                onChange={(e) =>
                  handleFileUpload(e, (url, name) => {
                    setAttachmentUrl(url);
                    setAttachmentName(name);
                  })
                }
              />
            </label>
            {attachmentName && (
              <button
                type="button"
                onClick={() => { setAttachmentUrl(''); setAttachmentName(''); }}
                className="text-redhill-muted hover:text-rh-black cursor-pointer"
                aria-label="Remove attachment"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs">{formError}</div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setRaiseOpen(false)} className="btn-secondary py-2.5 px-5">
              Cancel
            </button>
            <button type="submit" disabled={submitting || uploading} className="btn-primary py-2.5 px-6">
              {submitting ? 'Submitting…' : 'Submit Query'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
