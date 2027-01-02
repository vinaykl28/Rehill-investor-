import { Response } from 'express';
import fs from 'fs';
import db from '../db.js';
import { AuthRequest } from '../middlewares/auth.middleware.js';
import {
  notifyTeamNewTicket,
  notifyInvestorTicketUpdate,
  processOverdueTicketReminders,
} from '../services/ticketNotification.service.js';

const VALID_CATEGORIES = [
  'Investment & Capital',
  'Construction & Milestones',
  'Documentation & Legal',
  'Site Visit',
  'Account & Access',
  'General',
];

const VALID_STATUSES = ['open', 'under_review', 'resolved', 'reopened'];
const VALID_PRIORITIES = ['low', 'normal', 'high', 'urgent'];

let legacyArchived = false;

/**
 * Idempotently archives legacy chat conversations from `queries` into `tickets` + `ticket_activities`
 * so zero historical investor conversations are lost.
 */
export async function ensureLegacyQueriesArchived(): Promise<void> {
  if (legacyArchived) return;
  try {
    const existingArchived: any = await db.get(
      "SELECT COUNT(*) as count FROM tickets WHERE ticket_number LIKE 'RH-ARCH-%'"
    );
    if (Number(existingArchived?.count || 0) > 0) {
      legacyArchived = true;
      return;
    }

    const legacyThreads: any[] = await db.all(`
      SELECT DISTINCT q.user_id, q.project_id, p.name as project_name
      FROM queries q
      LEFT JOIN projects p ON p.id = q.project_id
    `);

    if (!legacyThreads || legacyThreads.length === 0) {
      legacyArchived = true;
      return;
    }

    let seq = 1;
    for (const thread of legacyThreads) {
      const msgs: any[] = await db.all(
        'SELECT * FROM queries WHERE user_id = ? AND project_id = ? ORDER BY created_at ASC, id ASC',
        thread.user_id,
        thread.project_id
      );
      if (!msgs.length) continue;

      const ticketNum = `RH-ARCH-${String(seq++).padStart(4, '0')}`;
      const firstMsg = msgs[0];
      const lastMsg = msgs[msgs.length - 1];
      const subject = thread.project_name
        ? `Archived Helpdesk Thread — ${thread.project_name}`
        : 'Archived Helpdesk Conversation';

      const res = await db.run(
        `INSERT INTO tickets (
          ticket_number, user_id, project_id, category, subject, description,
          status, priority, resolved_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'resolved', 'normal', ?, ?, ?)`,
        ticketNum,
        thread.user_id,
        thread.project_id || null,
        'General',
        subject,
        firstMsg.message,
        lastMsg.created_at || new Date().toISOString(),
        firstMsg.created_at || new Date().toISOString(),
        lastMsg.created_at || new Date().toISOString()
      );

      const ticketId = Number(res.lastInsertRowid);
      for (const m of msgs) {
        const isInvestorMsg = m.sender_role === 'investor';
        await db.run(
          `INSERT INTO ticket_activities (
            ticket_id, actor_id, actor_name, actor_role, activity_type, message, is_internal, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
          ticketId,
          isInvestorMsg ? thread.user_id : null,
          isInvestorMsg ? 'Investor' : 'Red Hill Team',
          m.sender_role || 'investor',
          isInvestorMsg ? 'clarification' : 'reply',
          m.message,
          m.created_at || new Date().toISOString()
        );
      }
    }
    legacyArchived = true;
  } catch (err) {
    console.error('Legacy query archive warning:', err);
  }
}

async function generateNextTicketNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `RH-${year}-`;
  const latest: any = await db.get(
    'SELECT ticket_number FROM tickets WHERE ticket_number LIKE ? ORDER BY id DESC LIMIT 1',
    `${prefix}%`
  );
  let nextSeq = 1;
  if (latest?.ticket_number) {
    const parts = String(latest.ticket_number).split('-');
    const parsed = parseInt(parts[2] || '0', 10);
    if (Number.isFinite(parsed) && parsed > 0) nextSeq = parsed + 1;
  }
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

export const uploadTicketAttachment = (req: AuthRequest, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  if (req.file.mimetype?.startsWith('image/') && req.file.size <= 4 * 1024 * 1024 && req.file.path) {
    try {
      const base64 = fs.readFileSync(req.file.path).toString('base64');
      try { fs.unlinkSync(req.file.path); } catch {}
      return res.json({
        url: `data:${req.file.mimetype};base64,${base64}`,
        filename: req.file.originalname,
      });
    } catch {
      // Fallback to /uploads path
    }
  }
  return res.json({
    url: `/uploads/${req.file.filename}`,
    filename: req.file.originalname,
  });
};

// =========================================================================
// INVESTOR ENDPOINTS
// =========================================================================

export const getInvestorTickets = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  await ensureLegacyQueriesArchived();

  try {
    const projectId = req.query.projectId ? Number(req.query.projectId) : null;
    let sql = `
      SELECT t.*, p.name as project_name, p.location as project_location,
        a.name as assigned_to_name,
        (SELECT ta.message FROM ticket_activities ta
         WHERE ta.ticket_id = t.id AND ta.is_internal = 0
         ORDER BY ta.created_at DESC, ta.id DESC LIMIT 1) as latest_response,
        (SELECT ta.created_at FROM ticket_activities ta
         WHERE ta.ticket_id = t.id AND ta.is_internal = 0
         ORDER BY ta.created_at DESC, ta.id DESC LIMIT 1) as latest_activity_at
      FROM tickets t
      LEFT JOIN projects p ON p.id = t.project_id
      LEFT JOIN users a ON a.id = t.assigned_to_user_id
      WHERE t.user_id = ?
    `;
    const params: any[] = [req.user.id];
    if (projectId) {
      sql += ' AND t.project_id = ?';
      params.push(projectId);
    }
    sql += ' ORDER BY t.updated_at DESC, t.id DESC';

    const tickets: any[] = await db.all(sql, ...params);
    const summary = {
      total: tickets.length,
      open: tickets.filter(t => t.status === 'open' || t.status === 'reopened').length,
      under_review: tickets.filter(t => t.status === 'under_review').length,
      resolved: tickets.filter(t => t.status === 'resolved').length,
    };

    res.json({ tickets, summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load tickets' });
  }
};

export const getInvestorTicketDetail = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const ticket: any = await db.get(
      `SELECT t.*, p.name as project_name, p.location as project_location,
              u.name as investor_name, u.email as investor_email, u.phone as investor_phone,
              a.name as assigned_to_name
       FROM tickets t
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN users a ON a.id = t.assigned_to_user_id
       WHERE t.id = ? AND t.user_id = ?`,
      req.params.id,
      req.user.id
    );

    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const activities = await db.all(
      `SELECT * FROM ticket_activities
       WHERE ticket_id = ? AND is_internal = 0
       ORDER BY created_at ASC, id ASC`,
      ticket.id
    );

    res.json({ ticket, activities });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load ticket details' });
  }
};

export const createInvestorTicket = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const { project_id, category, subject, description, attachment_url, attachment_name } = req.body;
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  const cleanDesc = typeof description === 'string' ? description.trim() : '';
  const cleanCat = VALID_CATEGORIES.includes(category) ? category : 'General';

  if (!cleanSubject || !cleanDesc) {
    return res.status(400).json({ error: 'Subject and description are required' });
  }

  try {
    const investor: any = await db.get('SELECT id, name, email, phone FROM users WHERE id = ?', req.user.id);
    if (!investor) return res.status(404).json({ error: 'Investor account not found' });

    let projectName: string | null = null;
    if (project_id) {
      const proj: any = await db.get('SELECT id, name FROM projects WHERE id = ?', Number(project_id));
      projectName = proj?.name || null;
    }

    const ticketNumber = await generateNextTicketNumber();
    const dueAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    const insertRes = await db.run(
      `INSERT INTO tickets (
        ticket_number, user_id, project_id, category, subject, description,
        status, priority, due_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'open', 'normal', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      ticketNumber,
      req.user.id,
      project_id ? Number(project_id) : null,
      cleanCat,
      cleanSubject,
      cleanDesc,
      dueAt
    );

    const ticketId = Number(insertRes.lastInsertRowid);

    await db.run(
      `INSERT INTO ticket_activities (
        ticket_id, actor_id, actor_name, actor_role, activity_type, message, attachment_url, attachment_name, is_internal
      ) VALUES (?, ?, ?, 'investor', 'created', ?, ?, ?, 0)`,
      ticketId,
      req.user.id,
      investor.name,
      cleanDesc,
      attachment_url || null,
      attachment_name || null
    );

    // Fire-and-forget Email + WhatsApp alerts to Redhill team
    notifyTeamNewTicket({
      ticketNumber,
      category: cleanCat,
      subject: cleanSubject,
      description: cleanDesc,
      projectName,
      investorName: investor.name,
      investorEmail: investor.email,
    }).catch(err => console.error('Team ticket notification failed:', err));

    res.status(201).json({
      id: ticketId,
      ticket_number: ticketNumber,
      status: 'open',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to raise query' });
  }
};

export const addInvestorClarification = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const { message, attachment_url, attachment_name } = req.body;
  const cleanMsg = typeof message === 'string' ? message.trim() : '';
  if (!cleanMsg) return res.status(400).json({ error: 'Clarification message is required' });

  try {
    const ticket: any = await db.get('SELECT * FROM tickets WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const investor: any = await db.get('SELECT id, name, email FROM users WHERE id = ?', req.user.id);
    const nextStatus = ticket.status === 'resolved' ? 'reopened' : ticket.status;

    await db.run(
      `INSERT INTO ticket_activities (
        ticket_id, actor_id, actor_name, actor_role, activity_type, message, attachment_url, attachment_name, is_internal
      ) VALUES (?, ?, ?, 'investor', 'clarification', ?, ?, ?, 0)`,
      ticket.id,
      req.user.id,
      investor?.name || 'Investor',
      cleanMsg,
      attachment_url || null,
      attachment_name || null
    );

    await db.run(
      'UPDATE tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      nextStatus,
      ticket.id
    );

    res.json({ success: true, status: nextStatus });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to add clarification' });
  }
};

export const acceptTicketResolution = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const ticket: any = await db.get('SELECT * FROM tickets WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const investor: any = await db.get('SELECT id, name FROM users WHERE id = ?', req.user.id);

    await db.run(
      "UPDATE tickets SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ticket.id
    );

    await db.run(
      `INSERT INTO ticket_activities (
        ticket_id, actor_id, actor_name, actor_role, activity_type, message, is_internal
      ) VALUES (?, ?, ?, 'investor', 'resolved', 'Investor accepted resolution and closed the ticket.', 0)`,
      ticket.id,
      req.user.id,
      investor?.name || 'Investor'
    );

    res.json({ success: true, status: 'resolved' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to accept resolution' });
  }
};

export const reopenInvestorTicket = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  try {
    const ticket: any = await db.get('SELECT * FROM tickets WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const investor: any = await db.get('SELECT id, name FROM users WHERE id = ?', req.user.id);

    await db.run(
      "UPDATE tickets SET status = 'reopened', resolved_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ticket.id
    );

    await db.run(
      `INSERT INTO ticket_activities (
        ticket_id, actor_id, actor_name, actor_role, activity_type, message, is_internal
      ) VALUES (?, ?, ?, 'investor', 'reopened', ?, 0)`,
      ticket.id,
      req.user.id,
      investor?.name || 'Investor',
      reason || 'Ticket reopened by investor for further review.'
    );

    res.json({ success: true, status: 'reopened' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to reopen ticket' });
  }
};

// =========================================================================
// ADMIN INVESTOR RELATIONS DESK ENDPOINTS
// =========================================================================

export const getAdminTickets = async (req: AuthRequest, res: Response) => {
  await ensureLegacyQueriesArchived();

  try {
    const { status, priority, category, search, overdueOnly } = req.query as Record<string, string | undefined>;

    const rows: any[] = await db.all(`
      SELECT t.*,
             u.name as investor_name, u.email as investor_email, u.phone as investor_phone,
             p.name as project_name,
             a.name as assigned_to_name,
             (SELECT ta.message FROM ticket_activities ta
              WHERE ta.ticket_id = t.id AND ta.is_internal = 0
              ORDER BY ta.created_at DESC, ta.id DESC LIMIT 1) as latest_message
      FROM tickets t
      LEFT JOIN users u ON u.id = t.user_id
      LEFT JOIN projects p ON p.id = t.project_id
      LEFT JOIN users a ON a.id = t.assigned_to_user_id
      ORDER BY t.updated_at DESC, t.id DESC
    `);

    const now = Date.now();
    const enriched = rows.map(r => {
      const dueTs = r.due_at ? new Date(r.due_at).getTime() : 0;
      const isOverdue = Boolean(
        dueTs &&
        dueTs < now &&
        ['open', 'under_review', 'reopened'].includes(r.status)
      );
      return { ...r, is_overdue: isOverdue };
    });

    const summary = {
      total: enriched.length,
      open: enriched.filter(t => t.status === 'open' || t.status === 'reopened').length,
      under_review: enriched.filter(t => t.status === 'under_review').length,
      resolved: enriched.filter(t => t.status === 'resolved').length,
      overdue: enriched.filter(t => t.is_overdue).length,
    };

    const filtered = enriched.filter(t => {
      if (status && status !== 'all' && t.status !== status) return false;
      if (priority && priority !== 'all' && t.priority !== priority) return false;
      if (category && category !== 'all' && t.category !== category) return false;
      if (overdueOnly === 'true' && !t.is_overdue) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${t.ticket_number} ${t.subject} ${t.investor_name || ''} ${t.investor_email || ''} ${t.project_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const staff = await db.all(
      "SELECT id, name, email, role FROM users WHERE role != 'investor' ORDER BY name ASC"
    );

    res.json({ tickets: filtered, summary, staff });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load tickets' });
  }
};

export const getAdminTicketDetail = async (req: AuthRequest, res: Response) => {
  try {
    const ticket: any = await db.get(
      `SELECT t.*,
              u.name as investor_name, u.email as investor_email, u.phone as investor_phone,
              p.name as project_name, p.location as project_location,
              a.name as assigned_to_name
       FROM tickets t
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN projects p ON p.id = t.project_id
       LEFT JOIN users a ON a.id = t.assigned_to_user_id
       WHERE t.id = ?`,
      req.params.id
    );
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const activities = await db.all(
      'SELECT * FROM ticket_activities WHERE ticket_id = ? ORDER BY created_at ASC, id ASC',
      ticket.id
    );

    res.json({ ticket, activities });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load ticket detail' });
  }
};

export const updateAdminTicket = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const { status, priority, assigned_to_user_id, assigned_department } = req.body;

  try {
    const existing: any = await db.get('SELECT * FROM tickets WHERE id = ?', req.params.id);
    if (!existing) return res.status(404).json({ error: 'Ticket not found' });

    const staffActor: any = await db.get('SELECT id, name FROM users WHERE id = ?', req.user.id);
    const newStatus = status && VALID_STATUSES.includes(status) ? status : existing.status;
    const newPriority = priority && VALID_PRIORITIES.includes(priority) ? priority : existing.priority;
    const newAssignee = assigned_to_user_id !== undefined ? (assigned_to_user_id ? Number(assigned_to_user_id) : null) : existing.assigned_to_user_id;
    const newDept = assigned_department !== undefined ? (assigned_department || null) : existing.assigned_department;

    const resolvedAt = newStatus === 'resolved' ? new Date().toISOString() : (newStatus !== 'resolved' ? null : existing.resolved_at);

    await db.run(
      `UPDATE tickets
       SET status = ?, priority = ?, assigned_to_user_id = ?, assigned_department = ?,
           resolved_at = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      newStatus,
      newPriority,
      newAssignee,
      newDept,
      resolvedAt,
      existing.id
    );

    const changes: string[] = [];
    if (newStatus !== existing.status) changes.push(`Status changed to ${newStatus.replace(/_/g, ' ')}`);
    if (newPriority !== existing.priority) changes.push(`Priority set to ${newPriority}`);
    if (newAssignee !== existing.assigned_to_user_id || newDept !== existing.assigned_department) {
      let assigneeName = 'Unassigned';
      if (newAssignee) {
        const u: any = await db.get('SELECT name FROM users WHERE id = ?', newAssignee);
        if (u?.name) assigneeName = u.name;
      }
      changes.push(`Assigned to ${assigneeName}${newDept ? ` (${newDept})` : ''}`);
    }

    if (changes.length > 0) {
      await db.run(
        `INSERT INTO ticket_activities (
          ticket_id, actor_id, actor_name, actor_role, activity_type, message, is_internal
        ) VALUES (?, ?, ?, ?, 'status_change', ?, 0)`,
        existing.id,
        req.user.id,
        staffActor?.name || 'Red Hill Team',
        req.user.role,
        changes.join(' · ')
      );
    }

    res.json({ success: true, status: newStatus, priority: newPriority });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update ticket' });
  }
};

export const respondToTicket = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const { message, attachment_url, attachment_name, mark_status } = req.body;
  const cleanMsg = typeof message === 'string' ? message.trim() : '';
  if (!cleanMsg) return res.status(400).json({ error: 'Response message is required' });

  try {
    const ticket: any = await db.get(
      `SELECT t.*, p.name as project_name
       FROM tickets t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.id = ?`,
      req.params.id
    );
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const staffActor: any = await db.get('SELECT id, name FROM users WHERE id = ?', req.user.id);
    const nextStatus =
      mark_status && VALID_STATUSES.includes(mark_status)
        ? mark_status
        : ticket.status === 'open' || ticket.status === 'reopened'
        ? 'under_review'
        : ticket.status;

    await db.run(
      `INSERT INTO ticket_activities (
        ticket_id, actor_id, actor_name, actor_role, activity_type, message, attachment_url, attachment_name, is_internal
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      ticket.id,
      req.user.id,
      staffActor?.name || 'Red Hill Team',
      req.user.role,
      nextStatus === 'resolved' ? 'resolved' : 'reply',
      cleanMsg,
      attachment_url || null,
      attachment_name || null
    );

    await db.run(
      `UPDATE tickets
       SET status = ?,
           resolved_at = CASE WHEN ? = 'resolved' THEN CURRENT_TIMESTAMP ELSE resolved_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      nextStatus,
      nextStatus,
      ticket.id
    );

    notifyInvestorTicketUpdate({
      ticketId: ticket.id,
      ticketNumber: ticket.ticket_number,
      userId: ticket.user_id,
      projectId: ticket.project_id,
      projectName: ticket.project_name,
      subject: ticket.subject,
      kind: nextStatus === 'resolved' ? 'resolved' : 'response',
      message: cleanMsg,
    }).catch(err => console.error('Investor ticket notification failed:', err));

    res.json({ success: true, status: nextStatus });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to post response' });
  }
};

export const addInternalNote = async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const cleanNote = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
  if (!cleanNote) return res.status(400).json({ error: 'Internal note cannot be empty' });

  try {
    const ticket: any = await db.get('SELECT id FROM tickets WHERE id = ?', req.params.id);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    const staffActor: any = await db.get('SELECT id, name FROM users WHERE id = ?', req.user.id);

    await db.run(
      `INSERT INTO ticket_activities (
        ticket_id, actor_id, actor_name, actor_role, activity_type, message, is_internal
      ) VALUES (?, ?, ?, ?, 'internal_note', ?, 1)`,
      ticket.id,
      req.user.id,
      staffActor?.name || 'Red Hill Team',
      req.user.role,
      cleanNote
    );

    await db.run('UPDATE tickets SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', ticket.id);

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to add internal note' });
  }
};

export const triggerOverdueReminders = async (_req: AuthRequest, res: Response) => {
  try {
    const count = await processOverdueTicketReminders();
    res.json({ success: true, remindedCount: count });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to process overdue reminders' });
  }
};
