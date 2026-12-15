const SUPPORT_TICKET_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSupportTicketId(value: string): boolean {
  return SUPPORT_TICKET_ID_RE.test(value);
}

/**
 * True for a URL that already points at one ticket's thread, e.g.
 * `/org/acme/property/villa/help-support/tickets/<uuid>`.
 */
export function isHelpSupportTicketDetailPath(pathname: string): boolean {
  const match = /\/help-support\/tickets\/([^/]+)\/?$/.exec(pathname);
  return Boolean(match?.[1] && isSupportTicketId(match[1]));
}
