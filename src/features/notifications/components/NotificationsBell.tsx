import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  Cpu,
  CreditCard,
  Download,
  FolderKanban,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { notify } from '@/shared/ui/Toast';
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

const CATEGORY_FILTERS: Array<{ value: 'ALL' | NotificationCategory; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'ORGANIZATION', label: 'Organization' },
  { value: 'TEAM_MANAGEMENT', label: 'Team' },
  { value: 'PROJECT', label: 'Project' },
  { value: 'MODERNIZATION', label: 'Modernization' },
  { value: 'DOWNLOAD', label: 'Downloads' },
  { value: 'CONTRACT_BILLING', label: 'Contract & Billing' },
  { value: 'SYSTEM', label: 'System' },
];

export function renderCategoryIcon(category?: NotificationCategory) {
  switch (category) {
    case 'ORGANIZATION':
      return <Building2 className="w-4 h-4 text-slate-600" aria-hidden="true" />;
    case 'TEAM_MANAGEMENT':
      return <Users className="w-4 h-4 text-indigo-600" aria-hidden="true" />;
    case 'PROJECT':
      return <FolderKanban className="w-4 h-4 text-sky-600" aria-hidden="true" />;
    case 'MODERNIZATION':
      return <Cpu className="w-4 h-4 text-[#244A70]" aria-hidden="true" />;
    case 'DOWNLOAD':
      return <Download className="w-4 h-4 text-emerald-700" aria-hidden="true" />;
    case 'CONTRACT_BILLING':
      return <CreditCard className="w-4 h-4 text-amber-700" aria-hidden="true" />;
    default:
      return <Bell className="w-4 h-4 text-slate-600" aria-hidden="true" />;
  }
}

export const NotificationsBell: React.FC = () => {
  const navigate = useNavigate();
  const { user, hasPermission } = useAuth();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);

  const [readFilter, setReadFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NotificationCategory>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState<boolean>(false);

  const fetchUnreadCount = useCallback(async () => {
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await notificationsApi.getUnreadCount();
      setUnreadCount(typeof res?.unreadCount === 'number' ? res.unreadCount : 0);
    } catch {
      // Keep UI responsive
    }
  }, [user?.id]);

  const fetchNotifications = useCallback(
    async (opts: { append?: boolean; cursor?: string | null } = {}) => {
      if (!user?.id) return;
      const append = Boolean(opts.append);

      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await notificationsApi.list({
          limit: 15,
          cursor: append && opts.cursor ? opts.cursor : undefined,
          isRead: readFilter === 'UNREAD' ? false : undefined,
          category: categoryFilter === 'ALL' ? undefined : categoryFilter,
        });

        const fetchedItems = Array.isArray(res?.items) ? res.items : [];
        setItems((prev) => {
          if (!append) return fetchedItems;
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...fetchedItems.filter((n) => !seen.has(n.id))];
        });
        setUnreadCount(typeof res?.unreadCount === 'number' ? res.unreadCount : 0);
        setNextCursor(res?.nextCursor ?? null);
        setHasMore(Boolean(res?.hasMore));
      } catch {
        if (!append) {
          setError('Could not load notifications. Try again.');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [user?.id, readFilter, categoryFilter],
  );

  useEffect(() => {
    setItems([]);
    setNextCursor(null);
    setHasMore(false);
    setExpandedId(null);
    void fetchUnreadCount();
    if (open) {
      void fetchNotifications({ append: false });
    }
  }, [user?.id]);

  useEffect(() => {
    if (open) {
      void fetchNotifications({ append: false });
    }
  }, [open, readFilter, categoryFilter, fetchNotifications]);

  useEffect(() => {
    if (!user?.id) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchUnreadCount();
      }
    }, 25_000);
    const onFocus = () => {
      void fetchUnreadCount();
      if (open) void fetchNotifications({ append: false });
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [user?.id, open, fetchUnreadCount, fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      const res = await notificationsApi.markAllRead({
        category: categoryFilter === 'ALL' ? undefined : categoryFilter,
      });
      setItems((current) =>
        readFilter === 'UNREAD'
          ? []
          : current.map((item) => ({ ...item, isRead: true })),
      );
      if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
      else if (categoryFilter === 'ALL') setUnreadCount(0);
      else void fetchUnreadCount();
    } catch {
      notify.error('Could not mark notifications as read. Try again.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, item: UserNotification) => {
    e.stopPropagation();
    try {
      const res = await notificationsApi.deleteNotification(item.id);
      setItems((prev) => prev.filter((n) => n.id !== item.id));
      if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
      else if (!item.isRead) setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      notify.error('Could not delete notification.');
    }
  };

  const handleNotificationClick = async (notification: UserNotification) => {
    if (!notification.isRead) {
      try {
        const res = await notificationsApi.markRead(notification.id);
        setItems((current) =>
          readFilter === 'UNREAD'
            ? current.filter((n) => n.id !== notification.id)
            : current.map((item) =>
                item.id === notification.id ? { ...item, isRead: true } : item,
              ),
        );
        if (typeof res?.unreadCount === 'number') setUnreadCount(res.unreadCount);
        else setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        void fetchUnreadCount();
      }
    }

    const resolution = resolveFe2NotificationTarget(notification, {
      hasPermission,
      isPlatformAdmin: Boolean(user?.isPlatformAdmin),
    });

    if (!resolution.allowed) {
      setExpandedId((prev) => (prev === notification.id ? null : notification.id));
      notify.warning(resolution.reason || 'You do not have permission to open this resource.');
      return;
    }

    if (resolution.targetPath) {
      setOpen(false);
      navigate(resolution.targetPath);
    } else {
      setExpandedId((prev) => (prev === notification.id ? null : notification.id));
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="p-1.5 text-[#475569] hover:text-[#244A70] hover:bg-[#F1F5F9] rounded-md transition-colors relative cursor-pointer"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#244A70] text-white text-[9px] leading-4 font-bold text-center ring-2 ring-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default bg-transparent"
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Notifications"
            className="fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[27rem] z-50 bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">Notifications</h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEF1F6] text-[#244A70] border border-[#DCE3EC]">
                  {unreadCount} unread
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  disabled={unreadCount === 0 || markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0652CC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{markingAll ? 'Updating...' : 'Mark all as read'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate('/notifications');
                  }}
                  className="text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
            </div>

            <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 bg-[#F1F5F9] p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setReadFilter('ALL')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    readFilter === 'ALL'
                      ? 'bg-white text-[#0F172A] shadow-2xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setReadFilter('UNREAD')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    readFilter === 'UNREAD'
                      ? 'bg-white text-[#244A70] shadow-2xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Unread ({unreadCount})
                </button>
              </div>

              <div className="relative">
                <select
                  aria-label="Filter notifications by category"
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'ALL' | NotificationCategory)
                  }
                  className="appearance-none h-7 pl-2.5 pr-7 text-[11px] font-medium bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#0F172A] outline-none focus:border-[#244A70] cursor-pointer"
                >
                  {CATEGORY_FILTERS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-[#64748B] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="max-h-[min(65vh,25rem)] overflow-y-auto divide-y divide-[#F1F5F9]">
              {loading ? (
                <div className="py-10 text-center space-y-2">
                  <RefreshCw className="w-5 h-5 animate-spin text-[#244A70] mx-auto" />
                  <p className="text-xs text-[#64748B]">Loading notifications…</p>
                </div>
              ) : error ? (
                <div role="alert" className="py-8 px-4 text-center space-y-2.5">
                  <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" />
                  <p className="text-xs font-medium text-[#0F172A]">{error}</p>
                  <button
                    type="button"
                    onClick={() => void fetchNotifications({ append: false })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#244A70] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-1.5">
                  <Bell className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-[#0F172A]">
                    {readFilter === 'UNREAD'
                      ? 'You are all caught up'
                      : 'You have no notifications yet.'}
                  </p>
                </div>
              ) : (
                <>
                  {items.map((notification) => {
                    const catMeta =
                      NOTIFICATION_CATEGORY_META[notification.category || 'SYSTEM'] ||
                      NOTIFICATION_CATEGORY_META.SYSTEM;
                    const isExpanded = expandedId === notification.id;
                    return (
                      <div
                        key={notification.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleNotificationClick(notification)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            void handleNotificationClick(notification);
                          }
                        }}
                        className={`group w-full text-left px-4 py-3 transition-colors cursor-pointer flex items-start gap-3 ${
                          notification.isRead
                            ? 'bg-white hover:bg-[#F8FAFC]'
                            : 'bg-blue-50/55 hover:bg-blue-50/85'
                        }`}
                      >
                        <div className="relative mt-0.5 shrink-0">
                          <div className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center">
                            {renderCategoryIcon(notification.category)}
                          </div>
                          {!notification.isRead && (
                            <span
                              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#0652CC] ring-2 ring-white"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`text-xs ${
                                notification.isRead
                                  ? 'font-medium text-[#0F172A]'
                                  : 'font-bold text-[#0F172A]'
                              }`}
                            >
                              {notification.title}
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete notification: ${notification.title}`}
                              onClick={(e) => void handleDelete(e, notification)}
                              className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p
                            className={`mt-1 text-xs leading-5 text-[#475569] ${
                              isExpanded ? '' : 'line-clamp-2'
                            }`}
                          >
                            {notification.message}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                            <time
                              className="text-[10px] text-[#64748B]"
                              dateTime={notification.createdAt}
                              title={new Date(notification.createdAt).toLocaleString()}
                            >
                              {formatRelativeTime(notification.createdAt)}
                            </time>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {hasMore && (
                    <div className="p-2.5 bg-[#F8FAFC] text-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void fetchNotifications({ append: true, cursor: nextCursor })}
                        className="w-full py-1.5 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#244A70] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {loadingMore && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                        <span>{loadingMore ? 'Loading more...' : 'Load more notifications'}</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
