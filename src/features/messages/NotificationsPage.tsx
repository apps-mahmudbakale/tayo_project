import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { Button, Card, EmptyState, LoadingSkeleton, PageHeader, StatusBadge } from '@/components/ui/primitives';

export function NotificationsPage() {
  const { profile } = useAuth();
  const qc = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications', profile?.id],
    enabled: Boolean(profile?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profile!.id)
        .order('created_at', { ascending: false })
        .limit(50);
      return data || [];
    },
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString(), acknowledged_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['unread-alerts-count'] });
    },
  });

  if (isLoading) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" subtitle="Actionable operational alerts grouped by priority." />

      {notifications.length === 0 ? (
        <EmptyState title="No notifications" description="You are all caught up." />
      ) : (
        <div className="space-y-3">
          {notifications.map((n: any) => (
            <Card key={n.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">{n.title}</span>
                  <StatusBadge tone={n.priority === 'action_required' ? 'danger' : n.priority === 'today' ? 'warning' : 'info'}>
                    {n.priority.replace('_', ' ')}
                  </StatusBadge>
                </div>
                <p className="mt-1 text-sm text-slate-700">{n.body}</p>
              </div>
              <div className="flex items-center gap-2">
                {n.action_url && (
                  <Link to={n.action_url} className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white">
                    Open Workflow
                  </Link>
                )}
                {!n.read_at && (
                  <Button size="sm" variant="outline" onClick={() => markRead.mutate(n.id)}>
                    Dismiss
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
