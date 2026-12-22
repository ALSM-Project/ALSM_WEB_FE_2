import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Bell, CheckCheck, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/shared/ui';
import { notify } from '@/shared/ui/Toast';
import { useAuth } from '@/features/auth/hooks/useAuth';
import {
  notificationsApi,
  type NotificationCategory,
  type UserNotification,
} from '../api/notifications.api';
import {
  formatRelativeTime,
  NOTIFICATION_CATEGORY_META,
  resolveFe2NotificationTarget,
} from '../utils/notificationHelpers';
import { renderCategoryIcon } from '../components/NotificationsBell';

const CATEGORIES: Array<{ value: 'ALL' | NotificationCategory; label: string }> = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'ORGANIZATION', label: 'Organization' },
  { value: 'TEAM_MANAGEMENT', label: 'Team Management' },
  { value: 'PROJECT', label: 'Project' },
  { value: 'MODERNIZATION', label: 'Modernization' },
  { value: 'DOWNLOAD', label: 'Downloads' },
  { value: 'CONTRACT_BILLING', label: 'Contract & Billing' },
  { value: 'SYSTEM', label: 'System' },
];

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();

  const [items, setItems] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);

  const [readFilter, setReadFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NotificationCategory>('ALL');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (opts: { append?: boolean; cursor?: string | null } = {}) => {
      const append = Boolean(opts.append);
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await notificationsApi.list({
          limit: 20,
          cursor: append && opts.cursor ? opts.cursor : undefined,
          isRead: readFilter === 'ALL' ? undefined : readFilter === 'READ',
          category: categoryFilter === 'ALL' ? undefined : categoryFilter,
        });
        const nextItems = Array.isArray(res?.items) ? res.items : [];
        setItems((prev) => {
          if (!append) return nextItems;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...nextItems.filter((n) => !seen.has(n.id))];
        });
        setUnreadCount(typeof res?.unreadCount === 'number' ? res.unreadCount : 0);
        setNextCursor(res?.nextCursor ?? null);
        setHasMore(Boolean(res?.hasMore));
      } catch {
        if (!append) setError('Could not load notifications.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [readFilter, categoryFilter],
  );

  useEffect(() => {
    void loadNotifications({ append: false });
  }, [loadNotifications, user?.id]);

  const handleMarkAllRead = async () => {
    try {
      const res = await notificationsApi.markAllRead({
        category: categoryFilter === 'ALL' ? undefined : categoryFilter,
      });
      setItems((prev) =>
        readFilter === 'UNREAD' ? [] : prev.map((n) => ({ ...n, isRead: true })),
      );
      if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
      else void loadNotifications({ append: false });
      notify.success('Notifications marked as read.');
    } catch {
      notify.error('Could not mark notifications as read.');
    }
  };

  const handleOpen = async (item: UserNotification) => {
    if (!item.isRead) {
      try {
        const res = await notificationsApi.markRead(item.id);
        setItems((prev) =>
          readFilter === 'UNREAD'
            ? prev.filter((n) => n.id !== item.id)
            : prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
        else setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // continue
      }
    }
    const resolution = resolveFe2NotificationTarget(item, {
      hasPermission,
      isPlatformAdmin: Boolean(user?.isPlatformAdmin),
    });
    if (!resolution.allowed) {
      notify.warning(resolution.reason || 'Missing permission to open resource.');
      return;
    }
    if (resolution.targetPath) navigate(resolution.targetPath);
  };

  const handleDelete = async (e: React.MouseEvent, item: UserNotification) => {
    e.stopPropagation();
    try {
      const res = await notificationsApi.deleteNotification(item.id);
      setItems((prev) => prev.filter((n) => n.id !== item.id));
      if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
    } catch {
      notify.error('Could not delete notification.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#DCE3EC]">
        <div>
          <h1 className="text-xl font-bold text-[#17263A]">Notifications</h1>
          <p className="text-xs text-slate-600 mt-0.5">{unreadCount} unread</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void loadNotifications({ append: false })}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
          <Button type="button" variant="primary" size="sm" disabled={unreadCount === 0} onClick={() => void handleMarkAllRead()}>
            <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
            Mark all as read
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-[#DCE3EC]">
        <div className="inline-flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-lg">
          {(['ALL', 'UNREAD', 'READ'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setReadFilter(tab)}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                readFilter === tab ? 'bg-white text-link shadow-2xs' : 'text-slate-600 hover:text-[#17263A]'
              }`}
            >
              {tab === 'ALL' ? 'All' : tab === 'UNREAD' ? `Unread (${unreadCount})` : 'Read'}
            </button>
          ))}
        </div>

        <NativeSelect
          aria-label="Category filter"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | NotificationCategory)}
          className="h-8 px-2.5 text-xs font-medium bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg text-[#17263A] outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="bg-white rounded-xl border border-[#DCE3EC] overflow-hidden divide-y divide-[#F1F5F9]">
        {loading ? (
          <div className="py-12 text-center space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin text-[#244A70] mx-auto" />
            <p className="text-xs text-slate-600">Loading notifications...</p>
          </div>
        ) : error ? (
          <div role="alert" className="py-12 px-4 text-center space-y-3">
            <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
            <p className="text-xs font-medium text-[#17263A]">{error}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadNotifications({ append: false })}>
              Retry
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-2">
            <Bell className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-[#17263A]">No notifications found</p>
          </div>
        ) : (
          <>
            {items.map((item) => {
              const catMeta =
                NOTIFICATION_CATEGORY_META[item.category || 'SYSTEM'] ||
                NOTIFICATION_CATEGORY_META.SYSTEM;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => void handleOpen(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void handleOpen(item);
                    }
                  }}
                  className={`p-4 flex items-start gap-3.5 cursor-pointer ${
                    item.isRead ? 'bg-white hover:bg-[#F8FAFC]' : 'bg-blue-50/50 hover:bg-blue-50/80'
                  }`}
                >
                  <div className="relative mt-0.5 shrink-0">
                    <div className="w-9 h-9 rounded-lg bg-white border border-[#DCE3EC] flex items-center justify-center">
                      {renderCategoryIcon(item.category)}
                    </div>
                    {!item.isRead && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#0652CC] ring-2 ring-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className={`text-sm ${item.isRead ? 'font-medium text-[#17263A]' : 'font-bold text-[#17263A]'}`}>
                        {item.title}
                      </h3>
                      <button
                        type="button"
                        aria-label={`Delete notification: ${item.title}`}
                        onClick={(e) => void handleDelete(e, item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.message}</p>
                    <div className="mt-2 flex items-center gap-2.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${catMeta.badgeClass}`}>
                        {catMeta.label}
                      </span>
                      <time dateTime={item.createdAt} className="text-xs text-slate-500">
                        {formatRelativeTime(item.createdAt)}
                      </time>
                    </div>
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <div className="p-3 bg-[#F8FAFC] text-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingMore}
                  onClick={() => void loadNotifications({ append: true, cursor: nextCursor })}
                >
                  {loadingMore ? 'Loading more...' : 'Load more'}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
export default NotificationsPage;
