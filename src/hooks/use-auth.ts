import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useHydrated, useNavigate } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isAdmin: boolean;
  pharmacy: { id: string; name: string; status: "pending" | "approved" | "rejected" } | null;
}

export const authQuery = queryOptions({
  queryKey: ["auth"],
  queryFn: async (): Promise<AuthUser | null> => {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const [roles, pharmacy, profile] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase.from("pharmacies").select("id,name,status").eq("owner_id", user.id).maybeSingle(),
      supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    ]);
    return {
      id: user.id,
      email: user.email ?? "",
      fullName: profile.data?.full_name ?? "",
      isAdmin: (roles.data ?? []).some((r) => r.role === "admin"),
      pharmacy: pharmacy.data ?? null,
    };
  },
  staleTime: 60_000,
});

/** Signed-in user for showing or hiding controls. Access is enforced by the database, not by this hook. */
export function useAuth() {
  const hydrated = useHydrated();
  const query = useQuery({ ...authQuery, enabled: hydrated });
  return { user: query.data ?? null, loading: !hydrated || query.isLoading };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  };
}
