/**
 * Turn free text into a URL-safe slug. Pure so it can run on the client, the
 * server and in tests.
 */
export function slugify(input: string, fallback = "test"): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 100)
    .replace(/-+$/g, "");

  return slug || fallback;
}
