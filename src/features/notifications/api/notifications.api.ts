import { apiClient } from '@/services/api/apiClient';

export type NotificationCategory =
  | 'ORGANIZATION'
  | 'TEAM_MANAGEMENT'
  | 'PROJECT'
  | 'MODERNIZATION'
  | 'DOWNLOAD'
  | 'CONTRACT_BILLING'
  | 'SYSTEM';

export interface UserNotification {
  id: string;
  recipientId?: string;
  organizationId?: string;
  type: 'INFO' | 'WARNING' | 'SUCCESS' | 'SECURITY' | string;
  category?: NotificationCategory;
  title: string;
  message: string;
  actorId?: string;
  resourceType?: string;
  resourceId?: string;
  actionUrl?: string;
  link?: string;
  metadata?: Record<string, unknown>;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type NotificationItem = UserNotification;

export interface NotificationListParams {
  limit?: number;
  cursor?: string;
  isRead?: boolean;
  category?: NotificationCategory;
  organizationId?: string;
}

export interface NotificationsResponse {
  items: UserNotification[];
  unreadCount: number;
  nextCursor?: string | null;
  hasMore?: boolean;
}

export type ListNotificationsResponse = NotificationsResponse;

export interface UnreadCountResponse {
  unreadCount: number;
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const notificationsApi = {
  list: async (params: NotificationListParams = {}): Promise<NotificationsResponse> => {
    const qs = buildQuery({
      limit: params.limit,
      cursor: params.cursor,
      isRead: params.isRead === undefined ? undefined : String(params.isRead),
      category: params.category,
      organizationId: params.organizationId,
    });
    return apiClient.get<NotificationsResponse>(`/notifications${qs}`);
  },

  getUnreadCount: async (
    params: { organizationId?: string; category?: NotificationCategory } = {},
  ): Promise<UnreadCountResponse> => {
    const qs = buildQuery({
      organizationId: params.organizationId,
      category: params.category,
    });
    return apiClient.get<UnreadCountResponse>(`/notifications/unread-count${qs}`);
  },

  markRead: async (
    id: string,
  ): Promise<{ id: string; isRead: boolean; readAt?: string; unreadCount?: number }> => {
    return apiClient.patch<{ id: string; isRead: boolean; readAt?: string; unreadCount?: number }>(
      `/notifications/${encodeURIComponent(id)}/read`,
      {},
    );
  },

  markAllRead: async (body?: {
    organizationId?: string;
    category?: NotificationCategory;
  }): Promise<{ updatedCount: number; unreadCount?: number }> => {
    return apiClient.patch<{ updatedCount: number; unreadCount?: number }>(
      '/notifications/read-all',
      body || {},
    );
  },

  deleteNotification: async (
    id: string,
  ): Promise<{ deleted: boolean; id: string; unreadCount?: number }> => {
    return apiClient.delete<{ deleted: boolean; id: string; unreadCount?: number }>(
      `/notifications/${encodeURIComponent(id)}`,
    );
  },
};
