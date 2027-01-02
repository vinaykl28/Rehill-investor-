import config from '../config/env.js';

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  skipped?: boolean;
  error?: string;
}

/**
 * Normalize a phone number to international digits (defaulting 10-digit numbers to India +91).
 */
export function normalizeWhatsAppNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11) return digits;
  return null;
}

/**
 * Send a message via the official Meta WhatsApp Business Cloud API.
 * Gracefully skips if WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is not configured.
 */
export async function sendWhatsAppMessage(to: string, body: string): Promise<WhatsAppSendResult> {
  const { accessToken, phoneNumberId, apiVersion } = config.whatsapp;
  const normalized = normalizeWhatsAppNumber(to);

  if (!normalized) {
    return { success: false, skipped: true, error: 'Invalid phone number' };
  }

  if (!accessToken || !phoneNumberId) {
    console.log(`[WhatsApp Cloud API] Credentials not configured; skipping message to ${normalized}`);
    return { success: false, skipped: true, error: 'WhatsApp credentials not configured' };
  }

  try {
    const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalized,
        type: 'text',
        text: {
          preview_url: true,
          body,
        },
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      console.error(`[WhatsApp Cloud API] Failed to send to ${normalized}:`, errMsg);
      return { success: false, error: errMsg };
    }

    const messageId = data?.messages?.[0]?.id;
    return { success: true, messageId };
  } catch (err: any) {
    console.error(`[WhatsApp Cloud API] Error sending to ${normalized}:`, err?.message || err);
    return { success: false, error: err?.message || 'Network error' };
  }
}
