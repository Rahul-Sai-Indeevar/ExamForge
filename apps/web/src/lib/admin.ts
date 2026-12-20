import "server-only";

import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isAdminEmail } from "./admin-policy";

export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdminEmail(user.email)) notFound();
  return user;
}
