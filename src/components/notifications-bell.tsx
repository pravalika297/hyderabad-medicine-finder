import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { timeAgo } from "@/lib/domain";

function NotificationLink({ type }: { type: string }) {
  const cls = "text-xs font-medium text-primary hover:underline";
  switch (type) {
    case "low_stock":
      return <Link to="/pharmacy/inventory" className={cls}>Open inventory</Link>;
    case "stock_update":
      return <Link to="/saved" className={cls}>Saved pharmacies</Link>;
    case "pharmacy_request":
      return <Link to="/admin/pharmacies" className={cls}>Review request</Link>;
    case "verification":
      return <Link to="/pharmacy" className={cls}>Open my pharmacy</Link>;
    case "report":
      return <Link to="/admin/reports" className={cls}>Open reports</Link>;
    default:
      return null;
  }
}

export function NotificationsBell({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["notifications", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id,type,title,body,read,created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
    refetchInterval: 60_000,
  });
  const unread = data.filter((n) => !n.read).length;
  const markRead = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", userId] }),
  });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unread} unread`}>
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
              {unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => markRead.mutate()}>
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {data.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            data.map((n) => (
              <div key={n.id} className={`border-b px-4 py-3 last:border-0 ${n.read ? "" : "bg-accent/50"}`}>
                <p className="text-sm font-medium">{n.title}</p>
                {n.body && <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>}
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
                  <NotificationLink type={n.type} />
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
