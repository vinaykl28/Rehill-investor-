import { Router } from 'express';
import {
  uploadTicketAttachment,
  getInvestorTickets,
  getInvestorTicketDetail,
  createInvestorTicket,
  addInvestorClarification,
  acceptTicketResolution,
  reopenInvestorTicket,
  getAdminTickets,
  getAdminTicketDetail,
  updateAdminTicket,
  respondToTicket,
  addInternalNote,
  triggerOverdueReminders,
} from '../controllers/ticket.controller.js';
import { authenticateToken, isAdmin } from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/upload.middleware.js';

const router = Router();

// Shared authenticated ticket attachment upload
router.post('/tickets/upload', authenticateToken, upload.single('file'), uploadTicketAttachment);

// Investor Relations (Investor Portal)
router.get('/investor/tickets', authenticateToken, getInvestorTickets);
router.get('/investor/tickets/:id', authenticateToken, getInvestorTicketDetail);
router.post('/investor/tickets', authenticateToken, createInvestorTicket);
router.post('/investor/tickets/:id/clarify', authenticateToken, addInvestorClarification);
router.post('/investor/tickets/:id/resolve', authenticateToken, acceptTicketResolution);
router.post('/investor/tickets/:id/reopen', authenticateToken, reopenInvestorTicket);

// Investor Relations Desk (Admin Portal)
router.get('/admin/tickets', authenticateToken, isAdmin, getAdminTickets);
router.get('/admin/tickets/:id', authenticateToken, isAdmin, getAdminTicketDetail);
router.patch('/admin/tickets/:id', authenticateToken, isAdmin, updateAdminTicket);
router.post('/admin/tickets/:id/respond', authenticateToken, isAdmin, respondToTicket);
router.post('/admin/tickets/:id/internal-note', authenticateToken, isAdmin, addInternalNote);
router.post('/admin/tickets/send-overdue-reminders', authenticateToken, isAdmin, triggerOverdueReminders);

export default router;
