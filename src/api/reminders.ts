import { ApiClient } from './api-client';

export type ReminderMode = 'Enabled' | 'DisabledRetain' | 'DisabledCancel';

export interface ReminderSettings {
  mode: ReminderMode;
  hasEverBeenEnabled: boolean;
  level1OffsetDays: number;
  level2OffsetDays: number;
  level3OffsetDays: number;
  sendTime: string;
  countryCode: string;
  allowedWeekdays: number[];
  excludedOpenInvoiceCount: number;
}

export interface ReminderItem {
  id: string;
  kind: 'Automated' | 'Manual';
  level: number;
  status: 'Scheduled' | 'Processing' | 'Sent' | 'Failed' | 'Skipped' | 'Cancelled';
  cancellationReason: string;
}

export interface ReminderState {
  invoiceId: string;
  automationEnabled: boolean;
  enrollment: 'Pending' | 'Enrolled' | 'Excluded';
  effectiveRecipient: string | null;
  nextReminder: ReminderItem | null;
  reminders: ReminderItem[];
}

export const REMINDER_SETTINGS_URL = '/parametres?panel=ai-automation&tab=relances';

export function getReminderSettings(api: ApiClient): Promise<ReminderSettings> {
  return api.get<ReminderSettings>('InvoiceReminder/GetSettings');
}

export function getReminderState(api: ApiClient, invoiceId: string): Promise<ReminderState> {
  return api.get<ReminderState>('InvoiceReminder/GetInvoiceReminderState', { invoiceId });
}

export function changeReminderMode(api: ApiClient, mode: ReminderMode, includeExistingInvoices = true): Promise<ReminderSettings> {
  return api.post<ReminderSettings>('InvoiceReminder/ChangeMode', { mode, includeExistingInvoices });
}

/**
 * Restricts sending to every day except today (UTC, Côte d'Ivoire's time zone), so reminders scheduled during the
 * test wait for tomorrow instead of being dispatched by the delivery worker (e-mail is not configured in E2E).
 */
export function holdRemindersUntilTomorrow(api: ApiClient): Promise<ReminderSettings> {
  const todayIso = ((new Date().getUTCDay() + 6) % 7) + 1;
  return api.put<ReminderSettings>('InvoiceReminder/UpdateSchedule', {
    level1OffsetDays: 1,
    level2OffsetDays: 7,
    level3OffsetDays: 14,
    sendTime: '09:00',
    countryCode: 'CI',
    allowedWeekdays: [1, 2, 3, 4, 5, 6, 7].filter((day) => day !== todayIso),
  });
}
