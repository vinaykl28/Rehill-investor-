import { useState, FormEvent, ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Paperclip,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Lock,
  Bell,
} from 'lucide-react';
import { apiFetch } from '../../api/client';
import { formatDate } from '../../utils/formatters';
import { getAssetUrl } from '../../config/env';

interface AdminTicket {
  id: number;
  ticket_number: string;
  user_id: number;
  investor_name?: string;
  investor_email?: string;
  investor_phone?: string;
  project_id?: number | null;
  project_name?: string | null;
  category: string;
  subject: string;
  description: string;
  status: 'open' | 'under_review' | 'resolved' | 'reopened';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assigned_to_user_id?: number | null;
  assigned_to_name?: string | null;
  assigned_department?: string | null;
  due_at?: string | null;
  is_overdue?: boolean;
  latest_message?: string | null;
  created_at: string;
  updated_at: string;
}

interface StaffMember {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface TicketActivity {
  id: number;
  actor_name?: string | null;
  actor_role?: string | null;
  activity_type: string;
  message?: string | null;
  attachment_url?: string | null;
  attachment_name?: string | null;
  is_internal: number;
  created_at: string;
}

const DEPARTMENTS = [
  'Investor Relations',
  'Finance & Capital Ledger',
  'Engineering & Milestones',
  'Legal & Documentation',
  'Site Operations',
];

const CATEGORIES = [
  'all',
  'Investment & Capital',
  'Construction & Milestones',
  'Documentation & Legal',
  'Site Visit',
  'Account & Access',
  'General',
];

export default function AdminQueries({ showToast }: { showToast?: (msg: string, type?: 'success' | 'error') => void }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Official response & private note composers
  const [responseText, setResponseText] = useState('');
  const [responseStatus, setResponseStatus] = useState<'under_review' | 'resolved'>('under_review');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sendingResponse, setSendingResponse] = useState(false);

  const [internalNote, setInternalNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);

  const queryParams = new URLSearchParams();
  if (statusFilter !== 'all') queryParams.set('status', statusFilter);
  if (priorityFilter !== 'all') queryParams.set('priority', priorityFilter);
  if (categoryFilter !== 'all') queryParams.set('category', categoryFilter);
  if (overdueOnly) queryParams.set('overdueOnly', 'true');
  if (search.trim()) queryParams.set('search', search.trim());

  const { data, isLoading } = useQuery<{
    tickets: AdminTicket[];
    summary: { total: number; open: number; under_review: number; resolved: number; overdue: number };
    staff: StaffMember[];
  }>({
    queryKey: ['admin-tickets', statusFilter, priorityFilter, categoryFilter, overdueOnly, search],
    queryFn: async () => {
      const res = await apiFetch(`/api/admin/tickets?${queryParams.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch tickets');
      return res.json();
    },
  });

  const tickets = data?.tickets || [];
  const summary = data?.summary || { total: 0, open: 0, under_review: 0, resolved: 0, overdue: 0 };
  const staff = data?.staff || [];

  const activeTicketId = selectedId ?? tickets[0]?.id ?? null;

  const { data: detailData, isLoading: loadingDetail } = useQuery<{
    ticket: AdminTicket;
    activities: TicketActivity[];
  }>({
    queryKey: ['admin-ticket-detail', activeTicketId],
    enabled: activeTicketId !== null,
    queryFn: async () => {
      const res = await apiFetch(`/api/admin/tickets/${activeTicketId}`);
      if (!res.ok) throw new Error('Failed to fetch ticket detail');
      return res.json();
    },
  });

  const activeTicket = detailData?.ticket;
  const activities = detailData?.activities || [];

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-tickets'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-ticket-detail', activeTicketId] }),
    ]);
  };

  const handleUpdateMeta = async (patch: Record<string, any>) => {
    if (!activeTicket) return;
    try {
      const res = await apiFetch(`/api/admin/tickets/${activeTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        showToast?.('Ticket updated', 'success');
        await refreshAll();
      }
    } catch {
      showToast?.('Failed to update ticket', 'error');
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch('/api/tickets/upload', { method: 'POST', body: fd });
      const resData = await res.json().catch(() => ({}));
      if (res.ok) {
        setAttachmentUrl(resData.url);
        setAttachmentName(resData.filename || file.name);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSendResponse = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !responseText.trim()) return;
    setSendingResponse(true);
    try {
      const res = await apiFetch(`/api/admin/tickets/${activeTicket.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: responseText.trim(),
          mark_status: responseStatus,
          attachment_url: attachmentUrl || null,
          attachment_name: attachmentName || null,
        }),
      });
      if (res.ok) {
        setResponseText('');
        setAttachmentUrl('');
        setAttachmentName('');
        showToast?.('Official response recorded and investor notified', 'success');
        await refreshAll();
      }
    } finally {
      setSendingResponse(false);
    }
  };

  const handleAddInternalNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !internalNote.trim()) return;
    setSavingNote(true);
    try {
      const res = await apiFetch(`/api/admin/tickets/${activeTicket.id}/internal-note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: internalNote.trim() }),
      });
      if (res.ok) {
        setInternalNote('');
        showToast?.('Private internal note saved', 'success');
        await refreshAll();
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleSendOverdueReminders = async () => {
    setSendingReminders(true);
    try {
      const res = await apiFetch('/api/admin/tickets/send-overdue-reminders', { method: 'POST' });
      const resData = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast?.(`Processed overdue reminders (${resData.remindedCount || 0} sent)`, 'success');
      }
    } finally {
      setSendingReminders(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#FAF8F0] border border-rh-champagne/40 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#0C2321] font-bold mb-1">
            Operations · Investor Relations Desk
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-light text-rh-black">
            Investor Queries &amp; Ticket Management
          </h1>
          <p className="text-xs sm:text-sm text-redhill-muted mt-1">
            Assign inquiries, record official responses, add private internal notes, and monitor overdue SLAs.
          </p>
        </div>
        <button
          type="button"
          disabled={sendingReminders}
          onClick={handleSendOverdueReminders}
          className="btn-secondary py-2.5 px-4 shrink-0"
        >
          <Bell className="w-4 h-4 text-[#0C2321]" />
          <span>{sendingReminders ? 'Sending…' : `Overdue Reminders (${summary.overdue})`}</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total', value: summary.total },
          { label: 'Open', value: summary.open },
          { label: 'Under Review', value: summary.under_review },
          { label: 'Overdue', value: summary.overdue, alert: summary.overdue > 0 },
          { label: 'Resolved', value: summary.resolved },
        ].map((s) => (
          <div key={s.label} className="lux-card p-4">
            <p className="text-[10px] uppercase tracking-[0.18em] text-redhill-muted font-medium">{s.label}</p>
            <p className={`font-serif text-2xl mt-1 tabular ${s.alert ? 'text-red-700' : 'text-rh-black'}`}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="lux-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-redhill-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Ticket ID, subject, investor, or project…"
            className="w-full bg-[#FAF8F0] border border-redhill-line pl-10 pr-3 py-2 text-xs text-rh-black outline-none focus:border-[#0C2321]"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-[#FAF8F0] border border-redhill-line px-3 py-2 text-xs">
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="under_review">Under Review</option>
          <option value="reopened">Reopened</option>
          <option value="resolved">Resolved</option>
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="bg-[#FAF8F0] border border-redhill-line px-3 py-2 text-xs">
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="normal">Normal</option>
          <option value="low">Low</option>
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="bg-[#FAF8F0] border border-redhill-line px-3 py-2 text-xs">
          {CATEGORIES.map(c => (
            <option key={c} value={c}>{c === 'all' ? 'All Categories' : c}</option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-xs text-rh-black cursor-pointer">
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
          <span>Overdue Only</span>
        </label>
      </div>

      {/* Main Split: Ticket Queue + Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Ticket Queue */}
        <div className="lg:col-span-5 lux-card overflow-hidden">
          <div className="px-4 py-3 border-b border-redhill-line bg-[#FAF8F0] text-[11px] font-bold uppercase tracking-[0.16em] text-[#0C2321]">
            Ticket Queue ({tickets.length})
          </div>
          <div className="max-h-[680px] overflow-y-auto divide-y divide-redhill-line">
            {isLoading ? (
              <div className="p-6 text-xs text-redhill-muted">Loading tickets…</div>
            ) : tickets.length === 0 ? (
              <div className="p-6 text-xs text-redhill-muted">No matching investor tickets.</div>
            ) : (
              tickets.map((t) => {
                const selected = t.id === activeTicketId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      selected ? 'bg-[#FAF8F0] border-l-2 border-[#0C2321]' : 'bg-white hover:bg-[#FAF8F0]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[11px] font-semibold text-[#0C2321]">{t.ticket_number}</span>
                      <div className="flex items-center gap-1.5">
                        {t.is_overdue && (
                          <span className="px-1.5 py-0.5 bg-red-50 text-red-700 border border-red-200 text-[9px] font-bold uppercase">
                            Overdue
                          </span>
                        )}
                        <span className="text-[10px] uppercase tracking-wider text-redhill-muted">
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm font-medium text-rh-black truncate">{t.subject}</p>
                    <p className="text-xs text-redhill-muted mt-0.5 truncate">
                      {t.investor_name || 'Investor'} {t.project_name ? `· ${t.project_name}` : ''}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Ticket Detail, Assignment, Timeline & Official Response */}
        <div className="lg:col-span-7 space-y-5">
          {!activeTicket || loadingDetail ? (
            <div className="lux-card p-8 text-sm text-redhill-muted">
              {activeTicketId ? 'Loading ticket workspace…' : 'Select a ticket from the queue to manage.'}
            </div>
          ) : (
            <>
              {/* Ticket Controls */}
              <div className="lux-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-redhill-line pb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-semibold text-[#0C2321]">{activeTicket.ticket_number}</span>
                      {activeTicket.is_overdue && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5">
                          <AlertTriangle className="w-3 h-3" /> Overdue
                        </span>
                      )}
                    </div>
                    <h2 className="font-serif text-xl sm:text-2xl font-light text-rh-black">{activeTicket.subject}</h2>
                    <p className="text-xs text-redhill-muted mt-1">
                      {activeTicket.investor_name} ({activeTicket.investor_email}) · {activeTicket.project_name || 'General Portfolio'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="field-label">Status</label>
                    <select
                      value={activeTicket.status}
                      onChange={(e) => handleUpdateMeta({ status: e.target.value })}
                      className="w-full bg-[#FAF8F0] border border-redhill-line px-3 py-2"
                    >
                      <option value="open">Open</option>
                      <option value="under_review">Under Review</option>
                      <option value="reopened">Reopened</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Priority</label>
                    <select
                      value={activeTicket.priority}
                      onChange={(e) => handleUpdateMeta({ priority: e.target.value })}
                      className="w-full bg-[#FAF8F0] border border-redhill-line px-3 py-2"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Department</label>
                    <select
                      value={activeTicket.assigned_department || ''}
                      onChange={(e) => handleUpdateMeta({ assigned_department: e.target.value })}
                      className="w-full bg-[#FAF8F0] border border-redhill-line px-3 py-2"
                    >
                      <option value="">Select Dept</option>
                      {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Assignee</label>
                    <select
                      value={activeTicket.assigned_to_user_id || ''}
                      onChange={(e) => handleUpdateMeta({ assigned_to_user_id: e.target.value || null })}
                      className="w-full bg-[#FAF8F0] border border-redhill-line px-3 py-2"
                    >
                      <option value="">Unassigned</option>
                      {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Activity Timeline */}
              <div className="lux-card p-6 space-y-5">
                <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#0C2321]">
                  Activity Timeline
                </h3>
                <ol className="relative border-l border-rh-champagne/60 ml-2 space-y-5 pl-5">
                  {activities.map((act) => {
                    const isInternal = Number(act.is_internal) === 1;
                    return (
                      <li key={act.id} className="relative">
                        <span
                          className={`absolute -left-[25px] top-1.5 w-2 h-2 ${
                            isInternal ? 'bg-amber-600' : 'bg-[#0C2321]'
                          }`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0C2321] flex items-center gap-1.5">
                            {isInternal && <Lock className="w-3 h-3 text-amber-700" />}
                            {isInternal ? 'Private Internal Note' : act.activity_type.replace(/_/g, ' ')}
                          </span>
                          <span className="text-[11px] text-redhill-muted tabular">
                            {formatDate(act.created_at)} · {act.actor_name || 'System'}
                          </span>
                        </div>
                        {act.message && (
                          <div className={`p-3.5 border text-sm leading-relaxed whitespace-pre-wrap ${
                            isInternal
                              ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                              : 'bg-[#FAF8F0] border-redhill-line text-rh-black'
                          }`}>
                            {act.message}
                          </div>
                        )}
                        {act.attachment_url && (
                          <a
                            href={getAssetUrl(act.attachment_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#0C2321] hover:underline"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                            <span>{act.attachment_name || 'Attachment'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* Official Response & Private Internal Note */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <form onSubmit={handleSendResponse} className="lux-card p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#0C2321]">
                    Official Investor Response
                  </p>
                  <textarea
                    rows={4}
                    value={responseText}
                    onChange={(e) => setResponseText(e.target.value)}
                    placeholder="Record official response visible to the investor…"
                    className="field resize-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-redhill-muted hover:text-[#0C2321] cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{attachmentName || (uploading ? 'Uploading…' : 'Attach Document')}</span>
                      <input type="file" className="hidden" onChange={handleFileUpload} />
                    </label>
                    <select
                      value={responseStatus}
                      onChange={(e) => setResponseStatus(e.target.value as any)}
                      className="bg-[#FAF8F0] border border-redhill-line px-2.5 py-1.5 text-xs"
                    >
                      <option value="under_review">Mark Under Review</option>
                      <option value="resolved">Mark Resolved</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={sendingResponse || uploading || !responseText.trim()}
                    className="btn-primary w-full py-2.5"
                  >
                    {sendingResponse ? 'Recording…' : 'Send Official Response'}
                  </button>
                </form>

                <form onSubmit={handleAddInternalNote} className="lux-card p-5 space-y-3 bg-[#FAF8F0]">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-900 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Private Internal Note
                  </p>
                  <textarea
                    rows={4}
                    value={internalNote}
                    onChange={(e) => setInternalNote(e.target.value)}
                    placeholder="Internal coordination notes (never visible to the investor)…"
                    className="field resize-none"
                  />
                  <button
                    type="submit"
                    disabled={savingNote || !internalNote.trim()}
                    className="btn-secondary w-full py-2.5"
                  >
                    {savingNote ? 'Saving…' : 'Save Internal Note'}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
