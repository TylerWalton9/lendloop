const payload = $input.first().json.payload;
const when = `${payload.startDate} to ${payload.endDate}`;
const text = {
  pending: `${payload.counterpartyName} asked to borrow ${payload.toolName} (${payload.toolCategory}), ${when}.`,
  approved: `${payload.counterpartyName} approved ${payload.toolName} (${when}).`,
  declined: `${payload.counterpartyName} declined the request for ${payload.toolName}.`,
  cancelled: `${payload.counterpartyName} cancelled the request for ${payload.toolName}.`,
  returned: `${payload.toolName} was marked returned.`,
}[payload.status] ?? `${payload.toolName} is now ${payload.status}.`;
const address = payload.notifyEmail || "no email on file";
const message = `To ${payload.notifyName} <${address}> (${payload.notifyRole}): ${text}`;
return [{
  json: {
    message,
    loanId: payload.loanId,
    eventId: payload.eventId,
    channel: "mock",
  },
}];
