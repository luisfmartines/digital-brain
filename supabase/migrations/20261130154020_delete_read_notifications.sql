grant delete on public.app_notifications to authenticated;

create policy "Delete your read notifications"
on public.app_notifications for delete to authenticated
using (recipient_id = (select auth.uid()) and read_at is not null);
