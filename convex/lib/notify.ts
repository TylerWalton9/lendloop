import type { LoanStatus, NotifyRole } from "./validators";

export function recipientsFor(status: LoanStatus): NotifyRole[] {
  switch (status) {
    case "pending":
    case "cancelled":
      return ["lender"];
    case "approved":
    case "declined":
      return ["borrower"];
    case "returned":
      return ["lender", "borrower"];
    default:
      return [];
  }
}

const EVENT_ID =
  /^loan:([^:]+):(pending|approved|declined|cancelled|returned):(lender|borrower):(\d+)$/;

export function eventIdFor(
  loanId: string,
  status: LoanStatus,
  role: NotifyRole,
  updatedAt: number,
): string {
  return `loan:${loanId}:${status}:${role}:${updatedAt}`;
}

export function parseEventId(eventId: string): {
  loanId: string;
  status: LoanStatus;
  role: NotifyRole;
  updatedAt: number;
} | null {
  const match = EVENT_ID.exec(eventId);
  if (!match) return null;
  return {
    loanId: match[1]!,
    status: match[2] as LoanStatus,
    role: match[3] as NotifyRole,
    updatedAt: Number(match[4]),
  };
}

export function notificationSummary(args: {
  status: LoanStatus;
  recipientName: string;
  counterpartyName: string;
  toolName: string;
  startDate: string;
  endDate: string;
}): string {
  const when = `${args.startDate} to ${args.endDate}`;
  switch (args.status) {
    case "pending":
      return `Notified ${args.recipientName} that ${args.counterpartyName} requested ${args.toolName} (${when}).`;
    case "approved":
      return `Notified ${args.recipientName} that ${args.counterpartyName} approved ${args.toolName} (${when}).`;
    case "declined":
      return `Notified ${args.recipientName} that ${args.counterpartyName} declined the request for ${args.toolName}.`;
    case "cancelled":
      return `Notified ${args.recipientName} that ${args.counterpartyName} cancelled the request for ${args.toolName}.`;
    case "returned":
      return `Notified ${args.recipientName} that ${args.toolName} was marked returned.`;
    default:
      return `Notified ${args.recipientName} about ${args.toolName}.`;
  }
}

export function reminderSummary(args: {
  borrowerName: string;
  toolName: string;
  dueDate: string;
}): string {
  return `Reminder for ${args.borrowerName}: ${args.toolName} was due ${args.dueDate}.`;
}
