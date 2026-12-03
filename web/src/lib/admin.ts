import type { User } from "@supabase/supabase-js";

export const ADMIN_EMAIL = "john.gedik@gmail.com";

export function isSiteAdmin(user: Pick<User, "email"> | null | undefined): boolean {
  return user?.email?.trim().toLowerCase() === ADMIN_EMAIL;
}
