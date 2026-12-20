/** Parse the comma-separated ADMIN_EMAILS allowlist into unique lowercase emails. */
export function parseAdminEmails(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,\s;]+/)
        .map((email) => email.trim().toLowerCase())
        .filter((email) => email.includes("@")),
    ),
  );
}

export function isAdminEmail(
  email: string | null | undefined,
  raw: string | null | undefined = process.env.ADMIN_EMAILS,
): boolean {
  if (!email) return false;
  return parseAdminEmails(raw).includes(email.trim().toLowerCase());
}
