import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { WeddingsShell } from "@/components/WeddingsShell";

export const Route = createFileRoute("/weddings")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
    if (!isAdmin) throw redirect({ to: "/portal" });
    return { user: data.user };
  },
  component: () => (
    <WeddingsShell>
      <Outlet />
    </WeddingsShell>
  ),
});
