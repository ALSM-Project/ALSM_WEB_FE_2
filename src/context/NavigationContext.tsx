import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { MenuItem, NavigationData } from '@/features/menus/types/menu';
import { resolveNavigationContext, BreadcrumbNode } from '@/shared/navigation/breadcrumbUtils';
import { useNavigationQuery } from '@/features/navigation/hooks/useNavigationQuery';
import { BackendNavItem } from '@/features/navigation/api/navigation.api';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { canUseSupport } from '@/features/support/state/supportAccess';

export interface NavigationContextType {
  sidebarNav: MenuItem[];
  navigation: NavigationData | null;
  loading: boolean;
  error: Error | null;
  refreshNavigation: () => Promise<void>;
  selectedItemId: string | null;
  setSelectedItemId: (id: string | null) => void;
  addItem: (itemData: Partial<MenuItem>, parentId?: string | null) => MenuItem;
  updateItem: (id: string, updates: Partial<MenuItem>) => void;
  deleteItem: (id: string) => { success: boolean; error?: string };
  moveItem: (id: string, newParentId: string | null) => { success: boolean; error?: string };
  reorderSibling: (id: string, direction: 'up' | 'down') => void;
  duplicateItem: (id: string) => MenuItem | null;
  resetToDefault: () => void;
  saveChanges: () => Promise<void>;
  isDirty: boolean;
  sectionTitle: string;
  pageTitle: string;
  breadcrumbs: BreadcrumbNode[];
  currentItem: MenuItem | null;
  dynamicLabels: Record<string, string>;
  setDynamicLabel: (key: string, label: string) => void;
  removeDynamicLabel: (key: string) => void;
  customBreadcrumbs: BreadcrumbNode[] | null;
  setCustomBreadcrumbs: (crumbs: BreadcrumbNode[] | null) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

const SUPPORT_GROUP_ID = 'web2_group_support';

/** Support staff use an isolated directory; the stored route points at the Platform Admin one. */
function resolveRoute(node: BackendNavItem, parentId?: string): string | undefined {
  if (parentId === SUPPORT_GROUP_ID && node.route === '/admin/organizations') return '/support';
  return node.route || undefined;
}

function mapBackendNodeToMenuItem(node: BackendNavItem, parentId?: string): MenuItem {
  return {
    id: node.id,
    label: node.label,
    icon: node.icon,
    path: resolveRoute(node, parentId),
    parentId: node.parentId || undefined,
    order: node.order,
    isVisible: node.visibility,
    permissions: node.requiredPermissions,
    openInNewTab: node.openInNewTab ?? false,
    hideParentLabel: node.hideParentLabel ?? false,
    children: node.children?.map((child) => mapBackendNodeToMenuItem(child, node.id)),
  };
}

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: backendNavNodes = [], isLoading, error, refetch } = useNavigationQuery('WEB_2');
  const { user, hasPermission } = useAuth();
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [dynamicLabels, setDynamicLabels] = useState<Record<string, string>>({});
  const [customBreadcrumbs, setCustomBreadcrumbsState] = useState<BreadcrumbNode[] | null>(null);

  const setDynamicLabel = useCallback((key: string, label: string) => {
    if (!key || !label) return;
    setDynamicLabels((prev) => {
      if (prev[key] === label) return prev;
      return { ...prev, [key]: label };
    });
  }, []);

  const removeDynamicLabel = useCallback((key: string) => {
    if (!key) return;
    setDynamicLabels((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const setCustomBreadcrumbs = useCallback((crumbs: BreadcrumbNode[] | null) => {
    setCustomBreadcrumbsState(crumbs);
  }, []);

  const sidebarNav = useMemo(() => {
    // The Menu Builder is the only source of sidebar items. Never add, rename or hide items here:
    // anything injected on the client reappears after an admin deletes it.
    const items = backendNavNodes.map((node) => mapBackendNodeToMenuItem(node));

    const isUserPlatformAdmin = Boolean(
      user?.isPlatformAdmin ||
        (Array.isArray(user?.roles) &&
          user.roles.some((r) => {
            const roleKey =
              typeof r === 'string'
                ? r
                : r && typeof r === 'object'
                  ? String((r as any).key || (r as any).id || (r as any).name || '')
                  : '';
            return ['ADMIN', 'SYSTEM_ADMIN', 'PLATFORM_ADMIN'].includes(roleKey.trim().toUpperCase());
          })),
    );

    // Permission filtering & empty parent group pruning
    const isPermitted = (item: MenuItem): boolean => {
      if (item.path === '/support') return canUseSupport(user);
      if (!user) return true; // If user profile is not yet loaded, avoid blanking during initial load
      if (isUserPlatformAdmin) return true;
      const itemLabelLower = (item.label || '').trim().toLowerCase();
      if (
        item.id === 'web2_group_administration' ||
        item.id === 'admin' ||
        itemLabelLower === 'administration' ||
        item.parentId === 'web2_group_administration'
      ) {
        return false;
      }
      if (!item.permissions || item.permissions.length === 0) return true;
      return item.permissions.some((perm) => hasPermission(perm));
    };

    const filterTree = (nodes: MenuItem[]): MenuItem[] => {
      return nodes
        .filter(isPermitted)
        .map((item) => {
          if (item.children && item.children.length > 0) {
            const filteredChildren = filterTree(item.children);
            filteredChildren.sort((a, b) => (a.order || 0) - (b.order || 0));
            return { ...item, children: filteredChildren };
          }
          return item;
        })
        .filter((item) => {
          if (!item.path) {
            return Boolean(item.children && item.children.length > 0);
          }
          return true;
        });
    };

    const filtered = filterTree(items);
    filtered.sort((a, b) => (a.order || 0) - (b.order || 0));

    return filtered;
  }, [backendNavNodes, user, hasPermission]);

  const navigationData: NavigationData = useMemo(() => ({
    topNav: [],
    sidebarNav,
    secondaryNav: {},
    contextualNav: [],
    personalization: {
      pinnedItems: [],
      recentItems: [],
      suggestedItems: [],
    },
    metadata: {
      totalItems: sidebarNav.length,
      isDefault: false,
      lastUpdated: new Date().toISOString(),
    },
  }), [sidebarNav]);

  const handleRefresh = async () => {
    await refetch();
  };

  return (
    <NavigationContext.Provider
      value={{
        sidebarNav,
        navigation: navigationData,
        loading: isLoading && (!backendNavNodes || backendNavNodes.length === 0) && sidebarNav.length === 0,
        error: (error as Error) || null,
        refreshNavigation: handleRefresh,
        selectedItemId,
        setSelectedItemId,
        addItem: () => ({ id: '', label: '', icon: '', path: '', isVisible: true, order: 0 }),
        updateItem: () => {},
        deleteItem: () => ({ success: true }),
        moveItem: () => ({ success: true }),
        reorderSibling: () => {},
        duplicateItem: () => null,
        resetToDefault: () => {},
        saveChanges: handleRefresh,
        isDirty: false,
        sectionTitle: 'Dashboard',
        pageTitle: 'Dashboard',
        breadcrumbs: [{ label: 'Dashboard' }],
        currentItem: null,
        dynamicLabels,
        setDynamicLabel,
        removeDynamicLabel,
        customBreadcrumbs,
        setCustomBreadcrumbs,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
};

const defaultContextValue: NavigationContextType = {
  sidebarNav: [],
  navigation: {
    topNav: [],
    sidebarNav: [],
    secondaryNav: {},
    contextualNav: [],
    personalization: { pinnedItems: [], recentItems: [], suggestedItems: [] },
    metadata: { totalItems: 0, isDefault: true, lastUpdated: new Date().toISOString() },
  },
  loading: false,
  error: null,
  refreshNavigation: async () => {},
  selectedItemId: null,
  setSelectedItemId: () => {},
  addItem: () => ({ id: '', label: '', icon: '', path: '', isVisible: true, order: 0 }),
  updateItem: () => {},
  deleteItem: () => ({ success: false }),
  moveItem: () => ({ success: false }),
  reorderSibling: () => {},
  duplicateItem: () => null,
  resetToDefault: () => {},
  saveChanges: async () => {},
  isDirty: false,
  sectionTitle: 'Dashboard',
  pageTitle: 'Dashboard',
  breadcrumbs: [{ label: 'Dashboard' }],
  currentItem: null,
  dynamicLabels: {},
  setDynamicLabel: () => {},
  removeDynamicLabel: () => {},
  customBreadcrumbs: null,
  setCustomBreadcrumbs: () => {},
};

function useSafeLocation(): { pathname: string; search: string } {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const location = useLocation();
    return { pathname: location.pathname, search: location.search };
  } catch {
    if (typeof window !== 'undefined') {
      return { pathname: window.location.pathname, search: window.location.search };
    }
    return { pathname: '/', search: '' };
  }
}

export const useNavigationContext = (): NavigationContextType => {
  const context = useContext(NavigationContext);
  const { pathname, search } = useSafeLocation();
  const base = context || defaultContextValue;

  const { sectionTitle, pageTitle, breadcrumbs, currentItem } = useMemo(() => {
    if (base.customBreadcrumbs) {
      const last = base.customBreadcrumbs[base.customBreadcrumbs.length - 1];
      return {
        sectionTitle: base.customBreadcrumbs[0]?.label || 'Dashboard',
        pageTitle: last?.label || 'Dashboard',
        breadcrumbs: base.customBreadcrumbs,
        currentItem: null,
      };
    }
    return resolveNavigationContext(base.sidebarNav, pathname, search, base.dynamicLabels);
  }, [base.sidebarNav, pathname, search, base.dynamicLabels, base.customBreadcrumbs]);

  return {
    ...base,
    sectionTitle,
    pageTitle,
    breadcrumbs,
    currentItem,
  };
};

export const useNavigation = useNavigationContext;
