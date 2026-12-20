import { DashboardShell } from "@/components/dashboard-shell";
import { isAdminEmail } from "@/lib/admin-policy";
import { displayNameFor, requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/queries";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  const name = profile?.displayName ?? displayNameFor(user);
  const username = profile?.username ?? user.email?.split("@")[0] ?? "student";
  const initial = name.charAt(0).toUpperCase();
  const isAdmin = isAdminEmail(user.email);

  return (
    <DashboardShell name={name} username={username} initial={initial} isAdmin={isAdmin}>
      {children}
    </DashboardShell>
  );
}
