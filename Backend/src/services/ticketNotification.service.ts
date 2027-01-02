import db from '../db.js';
import config from '../config/env.js';
import { sendEmailDetailed } from './email.service.js';
import { sendWhatsAppMessage } from './whatsapp.service.js';
import { createPortalNotifications } from './notification.service.js';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function getTeamNotificationTargets(assignedUserId?: number | null): Promise<{ emails: string[]; phones: string[] }> {
  const emails = new Set<string>(config.investorRelations.teamEmails);
  const phones = new Set<string>(config.whatsapp.teamNumbers);

  if (assignedUserId) {
    const assignee: any = await db.get('SELECT email, phone FROM users WHERE id = ?', assignedUserId);
    if (assignee?.email) emails.add(assignee.email);
    if (assignee?.phone) phones.add(assignee.phone);
  }

  if (emails.size === 0) {
    const admins: any[] = await db.all(
      "SELECT email, phone FROM users WHERE role IN ('super_admin', 'senior_admin', 'support_agent')"
    );
    for (const a of admins) {
      if (a.email) emails.add(a.email);
      if (a.phone && phones.size === 0) phones.add(a.phone);
    }
  }

  return { emails: Array.from(emails), phones: Array.from(phones) };
}

export async function notifyTeamNewTicket(params: {
  ticketNumber: string;
  category: string;
  subject: string;
  description: string;
  projectName?: string | null;
  investorName: string;
  investorEmail: string;
}) {
  const portalLink = `${config.FRONTEND_URL.replace(/\/+$/, '')}/admin?ticket=${encodeURIComponent(params.ticketNumber)}`;
  const projectLabel = params.projectName || 'General Portfolio';
  const targets = await getTeamNotificationTargets();

  const emailSubject = `[Red Hill Investor Relations] ${params.ticketNumber} — ${params.subject}`;
  const html = `
    <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 28px; background: #FAF8F0; color: #191919; border: 1px solid #DAD5C0;">
      <p style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #0C2321; font-weight: bold; margin: 0 0 12px;">
        Red Hill Investor Relations Desk
      </p>
      <h2 style="font-weight: normal; font-size: 24px; margin: 0 0 16px;">New Investor Query Raised</h2>
      <table style="width: 100%; border-collapse: collapse; font-family: sans-serif; font-size: 13px; margin-bottom: 20px;">
        <tr><td style="padding: 6px 0; color: #66645B; width: 130px;">Ticket ID</td><td style="padding: 6px 0; font-weight: bold;">${escapeHtml(params.ticketNumber)}</td></tr>
        <tr><td style="padding: 6px 0; color: #66645B;">Investor</td><td style="padding: 6px 0;">${escapeHtml(params.investorName)} (${escapeHtml(params.investorEmail)})</td></tr>
        <tr><td style="padding: 6px 0; color: #66645B;">Project</td><td style="padding: 6px 0;">${escapeHtml(projectLabel)}</td></tr>
        <tr><td style="padding: 6px 0; color: #66645B;">Category</td><td style="padding: 6px 0;">${escapeHtml(params.category)}</td></tr>
        <tr><td style="padding: 6px 0; color: #66645B;">Subject</td><td style="padding: 6px 0; font-weight: bold;">${escapeHtml(params.subject)}</td></tr>
      </table>
      <div style="background: #FFFFFF; border-left: 3px solid #0C2321; padding: 14px 16px; font-family: sans-serif; font-size: 13px; line-height: 1.6; margin-bottom: 22px;">
        ${escapeHtml(params.description)}
      </div>
      <a href="${portalLink}" style="display: inline-block; background: #0C2321; color: #F6F0D8; padding: 12px 22px; text-decoration: none; font-family: sans-serif; font-size: 12px; letter-spacing: 1px; text-transform: uppercase;">
        View &amp; Respond in Portal
      </a>
    </div>
  `;

  const whatsappText =
    `Red Hill Investor Relations — New Query\n` +
    `Ticket: ${params.ticketNumber}\n` +
    `Investor: ${params.investorName}\n` +
    `Project: ${projectLabel}\n` +
    `Category: ${params.category}\n` +
    `Subject: ${params.subject}\n` +
    `Respond in Portal: ${portalLink}`;

  await Promise.allSettled([
    ...targets.emails.map(to => sendEmailDetailed({ to, subject: emailSubject, html })),
    ...targets.phones.map(phone => sendWhatsAppMessage(phone, whatsappText)),
  ]);
}

export async function notifyInvestorTicketUpdate(params: {
  ticketId: number;
  ticketNumber: string;
  userId: number;
  projectId?: number | null;
  projectName?: string | null;
  subject: string;
  kind: 'response' | 'resolved';
  message: string;
}) {
  const investor: any = await db.get('SELECT id, name, email, phone FROM users WHERE id = ?', params.userId);
  if (!investor) return;

  const portalLink = params.projectId
    ? `${config.FRONTEND_URL.replace(/\/+$/, '')}/project/${params.projectId}?tab=relations&ticket=${encodeURIComponent(params.ticketNumber)}`
    : `${config.FRONTEND_URL.replace(/\/+$/, '')}/dashboard#support`;

  const actionLabel = params.kind === 'resolved' ? 'Resolved' : 'New Response';
  const emailSubject = `[Red Hill Investor Relations] ${params.ticketNumber} (${actionLabel}) — ${params.subject}`;
  const html = `
    <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; padding: 28px; background: #FAF8F0; color: #191919; border: 1px solid #DAD5C0;">
      <p style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #0C2321; font-weight: bold; margin: 0 0 12px;">
        Red Hill Investor Relations
      </p>
      <h2 style="font-weight: normal; font-size: 24px; margin: 0 0 12px;">
        ${params.kind === 'resolved' ? 'Your Query Has Been Marked Resolved' : 'Update on Your Investor Query'}
      </h2>
      <p style="font-family: sans-serif; font-size: 13px; color: #66645B; margin: 0 0 18px;">
        Dear ${escapeHtml(investor.name)}, our Investor Relations team has updated ticket <strong>${escapeHtml(params.ticketNumber)}</strong>${params.projectName ? ` (${escapeHtml(params.projectName)})` : ''}.
      </p>
      <div style="background: #FFFFFF; border-left: 3px solid #0C2321; padding: 14px 16px; font-family: sans-serif; font-size: 13px; line-height: 1.6; margin-bottom: 22px;">
        ${escapeHtml(params.message)}
      </div>
      <a href="${portalLink}" style="display: inline-block; background: #0C2321; color: #F6F0D8; padding: 12px 22px; text-decoration: none; font-family: sans-serif; font-size: 12px; letter-spacing: 1px; text-transform: uppercase;">
        View Ticket in Portal
      </a>
    </div>
  `;

  const whatsappText =
    `Red Hill Investor Relations (${actionLabel})\n` +
    `Ticket: ${params.ticketNumber}\n` +
    `Subject: ${params.subject}\n` +
    `View official response in your portal: ${portalLink}`;

  const tasks: Promise<any>[] = [
    sendEmailDetailed({ to: investor.email, subject: emailSubject, html }),
  ];

  if (investor.phone) {
    tasks.push(sendWhatsAppMessage(investor.phone, whatsappText));
  }

  if (params.projectId) {
    tasks.push(
      createPortalNotifications({
        projectId: Number(params.projectId),
        targetUserId: Number(params.userId),
        type: 'query',
        title: `Investor Relations (${params.ticketNumber}): ${actionLabel}`,
        message: params.message.slice(0, 160),
      })
    );
  }

  await Promise.allSettled(tasks);
}

export async function processOverdueTicketReminders(): Promise<number> {
  try {
    const openTickets: any[] = await db.all(`
      SELECT t.*, p.name as project_name, u.name as investor_name
      FROM tickets t
      LEFT JOIN projects p ON p.id = t.project_id
      LEFT JOIN users u ON u.id = t.user_id
      WHERE t.status IN ('open', 'under_review', 'reopened')
        AND t.due_at IS NOT NULL
    `);

    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    let reminded = 0;

    for (const t of openTickets) {
      const dueTs = new Date(t.due_at).getTime();
      if (!Number.isFinite(dueTs) || dueTs >= now) continue;

      const lastRemTs = t.last_reminder_at ? new Date(t.last_reminder_at).getTime() : 0;
      if (lastRemTs && now - lastRemTs < oneDayMs) continue;

      const portalLink = `${config.FRONTEND_URL.replace(/\/+$/, '')}/admin?ticket=${encodeURIComponent(t.ticket_number)}`;
      const targets = await getTeamNotificationTargets(t.assigned_to_user_id);

      const emailSubject = `[Overdue Reminder] ${t.ticket_number} — ${t.subject}`;
      const html = `
        <div style="font-family: sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; background: #FAF8F0; border: 1px solid #DAD5C0; color: #191919;">
          <p style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #9A181C; font-weight: bold;">Overdue Investor Query</p>
          <h3 style="margin: 8px 0 12px;">${escapeHtml(t.ticket_number)} — ${escapeHtml(t.subject)}</h3>
          <p style="font-size: 13px; color: #66645B;">Investor: ${escapeHtml(t.investor_name || 'Investor')} · Project: ${escapeHtml(t.project_name || 'Portfolio')}</p>
          <p style="font-size: 13px;">This query has passed its target response time and requires attention in the Investor Relations Desk.</p>
          <a href="${portalLink}" style="display: inline-block; margin-top: 12px; background: #0C2321; color: #F6F0D8; padding: 10px 18px; text-decoration: none; font-size: 12px; text-transform: uppercase;">Open Ticket</a>
        </div>
      `;
      const waMsg = `Overdue Query Reminder: ${t.ticket_number} (${t.subject}). Please respond in the Admin Investor Relations Desk: ${portalLink}`;

      await Promise.allSettled([
        ...targets.emails.map(to => sendEmailDetailed({ to, subject: emailSubject, html })),
        ...targets.phones.map(phone => sendWhatsAppMessage(phone, waMsg)),
      ]);

      await db.run('UPDATE tickets SET last_reminder_at = CURRENT_TIMESTAMP WHERE id = ?', t.id);
      reminded++;
    }

    return reminded;
  } catch (err) {
    console.error('Error processing overdue ticket reminders:', err);
    return 0;
  }
}
