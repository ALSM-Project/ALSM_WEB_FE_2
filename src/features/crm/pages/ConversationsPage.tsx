import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { env } from '@/shared/constants/env';
import {
  MessageSquare,
  Search,
  Plus,
  RefreshCw,
  Send,
  Lock,
  User,
  Building,
  Mail,
  Phone,
  CheckCircle2,
  Paperclip,
  FileText,
  X,
  ArrowLeft,
  PanelRightOpen,
} from 'lucide-react';
import {
  conversationsApi,
  CrmConversationItem,
  CrmConversationMessageItem,
  ConversationAttachmentItem,
  CreateConversationPayload,
  ConvertToLeadResult,
} from '../api/conversations.api';
import { ConvertConversationToLeadModal } from '../components/ConvertConversationToLeadModal';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { tokenStore } from '@/services/api/tokenStore';

export const ConversationsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const activeLeadIdParam = searchParams.get('leadId') || '';

  // Data states
  const [conversations, setConversations] = useState<CrmConversationItem[]>([]);
  const [activeConversation, setActiveConversation] = useState<CrmConversationItem | null>(null);
  const [messages, setMessages] = useState<CrmConversationMessageItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [, setWsConnected] = useState<boolean>(false);
  const wsRef = useRef<WebSocket | null>(null);

  // Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Composer state
  const [messageText, setMessageText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState<boolean>(false);
  const [pendingAttachments, setPendingAttachments] = useState<ConversationAttachmentItem[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resolveAttachmentUrl = (url?: string) => {
    if (!url) return '#';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${env.apiBaseUrl}${url.startsWith('/') ? url : `/${url}`}`;
  };

  // Convert to Lead Modal
  const [showConvertModal, setShowConvertModal] = useState<boolean>(false);

  // New Conversation Modal
  const [showNewModal, setShowNewModal] = useState<boolean>(false);
  const [modalForm, setModalForm] = useState<CreateConversationPayload>({
    title: '',
    customerName: '',
    customerEmail: '',
    companyName: '',
    channel: 'PORTAL',
    initialMessage: '',
    isInternal: false,
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const hubRef = useRef<HTMLDivElement>(null);
  const [hubWidth, setHubWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? (window.innerWidth >= 1440 ? 1200 : 880) : 1200,
  );
  const [dossierOpen, setDossierOpen] = useState(false);
  const [mobileShowList, setMobileShowList] = useState(false);

  useEffect(() => {
    const el = hubRef.current;
    if (!el) return;
    const updateWidth = (w: number) => {
      if (w > 0) setHubWidth((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
    };
    updateWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') {
      const onResize = () => updateWidth(el.getBoundingClientRect().width);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) updateWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isWideHub = hubWidth >= 1140;
  const isSinglePanelHub = hubWidth < 720;

  const handleConvertSuccess = (result: ConvertToLeadResult) => {
    setShowConvertModal(false);
    // Directly navigate to the newly converted Lead Dossier page
    navigate(`/sales/leads/${result.leadId}`);
  };

  const fetchConversations = async (autoSelectId?: string, signal?: AbortSignal) => {
    try {
      setLoading(true);
      const data = await conversationsApi.list(
        {
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          search: searchTerm || undefined,
          leadId: activeLeadIdParam || undefined,
        },
        signal,
      );
      if (signal?.aborted) return;
      setConversations(data);

      if (data.length > 0) {
        const toSelect = autoSelectId
          ? data.find((c) => c.id === autoSelectId) || data[0]
          : activeConversation
          ? data.find((c) => c.id === activeConversation.id) || data[0]
          : data[0];
        setActiveConversation(toSelect);
        void loadMessages(toSelect.id, signal);
      } else {
        setActiveConversation(null);
        setMessages([]);
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      console.error('Failed to load conversations:', err);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  const loadMessages = async (conversationId: string, signal?: AbortSignal) => {
    try {
      setMessagesLoading(true);
      const msgs = await conversationsApi.listMessages(conversationId, signal);
      if (signal?.aborted) return;
      setMessages(msgs);
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      console.error('Failed to load messages:', err);
    } finally {
      if (!signal?.aborted) {
        setMessagesLoading(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void fetchConversations(undefined, controller.signal);
    return () => controller.abort();
  }, [statusFilter, activeLeadIdParam]);

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  // WebSocket Live Realtime Integration
  useEffect(() => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined' || (import.meta as any).env?.MODE === 'test') return;

    const resolveWsUrl = () => {
      const apiBase = (import.meta as any).env?.VITE_API_BASE_URL;
      if (apiBase && /^https?:\/\//i.test(apiBase)) {
        const parsed = new URL(apiBase);
        const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${wsProto}//${parsed.host}/ws/crm-chat`;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const hostname = window.location.hostname || 'localhost';
      const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
      return isLocal
        ? `${protocol}//${hostname}:3000/ws/crm-chat`
        : `${protocol}//${window.location.host}/ws/crm-chat`;
    };
    const wsUrl = resolveWsUrl();

    let ws: WebSocket | null = null;
    let reconnectTimer: any = null;
    let isDisposed = false;

    const connect = () => {
      if (isDisposed) return;
      try {
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsConnected(true);
          ws?.send(
            JSON.stringify({
              type: 'JOIN',
              token: tokenStore.getAccessToken(),
              role: 'SALES_REP',
              userId: user?.id,
              userEmail: user?.email,
              userName: user?.fullName,
              conversationId: activeConversation?.id,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'NEW_MESSAGE') {
              const { conversationId, message } = data;
              // If incoming message belongs to active conversation, append it
              setActiveConversation((curr) => {
                if (curr && curr.id === conversationId) {
                  setMessages((prev) => {
                    if (prev.some((m) => m.id === message.id)) return prev;
                    return [...prev, message];
                  });
                }
                return curr;
              });

              // Update conversation snippet in left list
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === conversationId
                    ? {
                        ...c,
                        lastMessage: message.isInternal ? `[Note] ${message.content}` : message.content,
                        lastMessageAt: message.createdAt || new Date().toISOString(),
                      }
                    : c
                )
              );
            } else if (data.type === 'CONVERSATION_UPDATED') {
              const updated = data.conversation;
              setConversations((prev) => {
                const idx = prev.findIndex((c) => c.id === updated.id);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = { ...next[idx], ...updated };
                  return next;
                }
                return [updated, ...prev];
              });
            }
          } catch (err) {
            console.error('Failed to parse WebSocket message:', err);
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          wsRef.current = null;
          if (!isDisposed) {
            const retryAttempt = (ws as unknown as { __retryCount?: number }).__retryCount ?? 0;
            if (retryAttempt < 5) {
              const delayMs = Math.min(30000, 3000 * Math.pow(2, retryAttempt));
              reconnectTimer = setTimeout(() => {
                if (!document.hidden && !isDisposed) connect();
              }, delayMs);
            }
          }
        };

        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch (err) {
        setWsConnected(false);
      }
    };

    const initTimer = setTimeout(connect, 50);

    return () => {
      isDisposed = true;
      clearTimeout(initTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
      wsRef.current = null;
    };
  }, [user?.id, user?.email]);

  // Notify WebSocket server when active conversation changes
  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && activeConversation?.id) {
      wsRef.current.send(
        JSON.stringify({
          type: 'JOIN',
          role: 'SALES_REP',
          userId: user?.id,
          userEmail: user?.email,
          userName: user?.fullName,
          conversationId: activeConversation.id,
        })
      );
    }
  }, [activeConversation?.id]);

  const handleSelectConversation = (conv: CrmConversationItem) => {
    setActiveConversation(conv);
    loadMessages(conv.id);
  };

  const handleAttachmentSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingAttachment(true);
      const uploaded = await conversationsApi.uploadAttachment(file);
      setPendingAttachments((prev) => [...prev, uploaded]);
    } catch (err) {
      console.error('Failed to upload attachment:', err);
    } finally {
      setUploadingAttachment(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!messageText.trim() && pendingAttachments.length === 0) || !activeConversation || sending) return;

    const content = messageText.trim() || `Sent ${pendingAttachments.length} attachment${pendingAttachments.length === 1 ? '' : 's'}`;
    try {
      setSending(true);
      const newMsg = await conversationsApi.postMessage(activeConversation.id, {
        content,
        isInternal: isInternalNote,
        ...(pendingAttachments.length > 0 ? { attachments: pendingAttachments } : {}),
      });

      setMessages((prev) => [...prev, newMsg]);
      setMessageText('');
      setPendingAttachments([]);

      // Refresh conversation item in list to update lastMessage
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                lastMessage: isInternalNote ? `[Note] ${newMsg.content}` : newMsg.content,
                lastMessageAt: new Date().toISOString(),
              }
            : c
        )
      );
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!activeConversation) return;
    try {
      const updated = await conversationsApi.updateStatus(activeConversation.id, newStatus);
      setActiveConversation(updated);
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, status: updated.status } : c))
      );
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleCreateNewConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await conversationsApi.create(modalForm);
      setShowNewModal(false);
      setModalForm({
        title: '',
        customerName: '',
        customerEmail: '',
        companyName: '',
        channel: 'PORTAL',
        initialMessage: '',
        isInternal: false,
      });
      await fetchConversations(created.id);
    } catch (err) {
      console.error('Failed to create conversation:', err);
    }
  };

  const cleanDisplayTitle = (title: string) => {
    return title ? title.replace(/\s*[—–]\s*/g, ' · ') : '';
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">OPEN</span>;
      case 'IN_PROGRESS':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">IN PROGRESS</span>;
      case 'WAITING_ON_CUSTOMER':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">WAITING</span>;
      case 'CLOSED':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">CLOSED</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">{status}</span>;
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#17263A] tracking-tight">Conversations</h1>
          
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {activeLeadIdParam && (
            <button
              onClick={() => setSearchParams({})}
              className="text-xs text-link hover:underline font-medium px-2 py-1"
            >
              Clear lead filter
            </button>
          )}

          <button
            onClick={() => fetchConversations()}
            disabled={loading}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-[#DCE3EC] text-[#17263A] rounded-xl text-xs font-semibold hover:bg-[#F8FAFC] transition-colors shadow-2xs cursor-pointer"
            title="Refresh Conversations"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#244A70]' : 'text-[#64748B]'}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => setShowNewModal(true)}
            className="flex items-center justify-center gap-1.5 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-[#1b3855] transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Conversation</span>
          </button>
        </div>
      </div>

      {/* Adaptive Communication Hub (3-panel on wide, 2-panel + Dossier Drawer on laptop, Master-Detail on mobile) */}
      <div
        ref={hubRef}
        className="bg-white rounded-xl border border-[#DCE3EC] overflow-hidden flex h-[calc(100dvh-11rem)] min-h-[540px] max-h-[820px] min-w-0"
      >
        {/* Left Panel: Conversation Thread List */}
        {(!isSinglePanelHub || !activeConversation || mobileShowList) && (
          <div
            className={`${
              isSinglePanelHub ? 'w-full' : isWideHub ? 'w-80' : 'w-64'
            } border-r border-[#DCE3EC] flex flex-col shrink-0 bg-white min-h-0`}
          >
          {/* Search & Status Filters */}
          <div className="p-3.5 border-b border-[#DCE3EC] space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchConversations()}
                placeholder="Search conversations..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#F8FAFC] focus:bg-white border border-[#DCE3EC] focus:border-focus rounded-lg text-[#17263A] placeholder:text-slate-600 outline-none transition-all"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none text-xs">
              {['ALL', 'OPEN', 'IN_PROGRESS', 'CLOSED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    statusFilter === st
                      ? 'bg-primary text-white'
                      : 'bg-[#F8FAFC] text-slate-700 hover:bg-[#DCE3EC]'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st === 'IN_PROGRESS' ? 'Active' : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Cards List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#DCE3EC]">
            {loading && conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-600">
                <RefreshCw className="w-5 h-5 mx-auto animate-spin text-[#244A70] mb-2" />
                Loading conversations...
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-600">
                <MessageSquare className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                No conversations found.
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    onClick={() => {
                      handleSelectConversation(conv);
                      setMobileShowList(false);
                    }}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer flex flex-col gap-1.5 ${
                      isActive
                        ? 'bg-brand-surface border-l-4 border-l-brand-accent'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#17263A] truncate">
                        {conv.customerName}
                      </span>
                      {getStatusBadge(conv.status)}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                      <Building className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{conv.companyName || 'Individual Contact'}</span>
                    </div>

                    <p className="text-xs font-semibold text-slate-800 line-clamp-1">
                      {cleanDisplayTitle(conv.title)}
                    </p>

                    <p className="text-xs text-slate-600 line-clamp-1">
                      {cleanDisplayTitle(conv.lastMessage || 'No messages yet')}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>
        )}

        {/* Center Panel: Active Conversation & Messages */}
        {(!isSinglePanelHub || (activeConversation && !mobileShowList)) && (
        activeConversation ? (
          <div className="flex-1 flex flex-col bg-white min-w-0 min-h-0">
            {/* Conversation Header */}
            <div className="px-4 sm:px-5 py-3 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2.5 bg-white shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  {isSinglePanelHub && (
                    <button
                      type="button"
                      onClick={() => setMobileShowList(true)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#DCE3EC] text-xs font-semibold text-[#17263A] hover:bg-slate-50 shrink-0 cursor-pointer"
                      aria-label="Back to conversations list"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Inbox</span>
                    </button>
                  )}
                  <h2 className="text-sm font-bold text-[#17263A] tracking-tight truncate">
                    {activeConversation.title}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-600">
                  <span className="truncate">{activeConversation.customerName} &bull; {activeConversation.customerEmail}</span>
                  <span className="px-2 py-0.5 rounded text-xs bg-[#EEF1F6] text-[#244A70] font-semibold shrink-0">
                    {activeConversation.channel}
                  </span>
                </div>
              </div>

              {/* Status Selector & Dossier Drawer Trigger */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-medium text-slate-600 hidden sm:inline">Status:</span>
                <NativeSelect
                  aria-label="Conversation status"
                  value={activeConversation.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="py-1 px-2.5 text-xs bg-white border border-[#DCE3EC] rounded-md font-semibold text-[#17263A] outline-none cursor-pointer"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="WAITING_ON_CUSTOMER">Waiting on Customer</option>
                  <option value="CLOSED">Closed</option>
                </NativeSelect>
                {!isWideHub && (
                  <button
                    type="button"
                    onClick={() => setDossierOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#DCE3EC] bg-[#F8FAFC] hover:bg-slate-100 text-xs font-semibold text-[#244A70] cursor-pointer"
                    aria-label="Open Lead Dossier"
                  >
                    <PanelRightOpen className="w-3.5 h-3.5" />
                    <span>Details</span>
                  </button>
                )}
              </div>
            </div>

            {/* Message Thread History */}
            <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto space-y-4 bg-[#F8FAFC]/40">
              {messagesLoading ? (
                <div className="py-12 text-center text-xs text-slate-600">
                  <RefreshCw className="w-5 h-5 mx-auto animate-spin text-[#244A70] mb-2" />
                  Loading message history...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-600">
                  No messages recorded in this conversation yet.
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.isInternal) {
                    return (
                      <div
                        key={msg.id}
                        className="p-4 rounded-xl border border-amber-200 bg-amber-50/90 text-amber-950 space-y-1.5 max-w-2xl mx-auto"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
                          <div className="flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-700" />
                            <span>Internal Staff Note &bull; {msg.senderName}</span>
                          </div>
                          <span className="text-xs font-mono text-amber-700">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed whitespace-pre-wrap">{cleanDisplayTitle(msg.content)}</p>
                      </div>
                    );
                  }

                  const isMe = msg.senderRole === 'SALES_REP' || msg.senderRole === 'STAFF';

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col max-w-xl ${isMe ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                    >
                      <div className="flex items-center gap-2 mb-1 px-1">
                        <span className="text-xs font-bold text-[#17263A]">
                          {msg.senderName}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div
                        className={`p-3.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                          isMe
                            ? 'bg-[#244A70] text-white rounded-tr-none shadow-xs'
                            : 'bg-white border border-[#DCE3EC] text-slate-900 rounded-tl-none'
                        }`}
                      >
                        {cleanDisplayTitle(msg.content)}
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mt-2 space-y-1.5">
                            {msg.attachments.map((att, idx) => {
                              const isImage = att.mimeType?.startsWith('image/');
                              const fullUrl = resolveAttachmentUrl(att.url);
                              return isImage ? (
                                <a
                                  key={att.fileId || idx}
                                  href={fullUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block overflow-hidden rounded-lg border border-black/10"
                                >
                                  <img src={fullUrl} alt={att.name} className="max-h-40 w-full object-cover" />
                                </a>
                              ) : (
                                <a
                                  key={att.fileId || idx}
                                  href={fullUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs border ${
                                    isMe
                                      ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate max-w-[200px]">{att.name}</span>
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Box */}
            <div className="p-3.5 sm:p-4 border-t border-[#DCE3EC] bg-white space-y-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsInternalNote(false)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    !isInternalNote
                      ? 'bg-primary text-white'
                      : 'bg-[#EEF1F6] text-slate-700 hover:bg-[#DCE3EC]'
                  }`}
                >
                  Customer Message
                </button>
                <button
                  type="button"
                  onClick={() => setIsInternalNote(true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    isInternalNote
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#EEF1F6] text-slate-700 hover:bg-[#DCE3EC]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Internal Note</span>
                </button>
              </div>

              <div className="relative">
                <textarea
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={3}
                  placeholder={
                    isInternalNote
                      ? 'Write a private internal note for the team (never shared with customer)...'
                      : 'Write a message to the customer...'
                  }
                  className={`w-full p-3 text-xs rounded-xl border outline-none transition-all resize-none ${
                    isInternalNote
                      ? 'bg-amber-50/40 border-amber-300 focus:border-amber-500'
                      : 'bg-[#F8FAFC] focus:bg-white border-[#DCE3EC] focus:border-focus'
                  }`}
                />
              </div>

              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pendingAttachments.map((att, idx) => (
                    <span
                      key={att.fileId || idx}
                      className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-md px-2.5 py-1 text-xs text-slate-700"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#244A70]" />
                      <span className="truncate max-w-[160px]">{att.name}</span>
                      <button
                        type="button"
                        onClick={() => setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Remove ${att.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-600">
                <div className="flex items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleAttachmentSelect}
                    accept="image/*,.pdf,.txt,.csv,.json,.doc,.docx,.xls,.xlsx,.zip"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAttachment || sending}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DCE3EC] bg-[#F8FAFC] hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{uploadingAttachment ? 'Uploading...' : 'Attach File'}</span>
                  </button>
                  <span>Press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-xs text-slate-700 font-semibold">Ctrl + Enter</kbd> to send</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={(!messageText.trim() && pendingAttachments.length === 0) || sending || uploadingAttachment}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl text-white transition-colors cursor-pointer disabled:opacity-50 shadow-2xs ${
                    isInternalNote ? 'bg-amber-600 hover:bg-amber-700' : 'bg-primary hover:bg-[#1b3855]'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isInternalNote ? 'Save Note' : 'Send Message'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 bg-[#F8FAFC] min-w-0">
            <MessageSquare className="w-12 h-12 text-slate-300 mb-3" />
            <h2 className="text-base font-bold text-[#17263A]">No conversation selected</h2>
            <p className="text-xs text-slate-600 max-w-sm mt-1">
              Select a conversation from the left panel or initiate a new conversation to begin.
            </p>
          </div>
        ))}

        {/* Right Panel: Lead & Opportunity Context Sidebar (Inline on wide screens) */}
        {isWideHub && activeConversation && (
          <div className="w-72 border-l border-[#DCE3EC] bg-white flex flex-col divide-y divide-[#DCE3EC] shrink-0 overflow-y-auto">
            <div className="p-4 space-y-2.5">
              <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Lead Dossier
              </h2>
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#17263A]">
                  {activeConversation.companyName || 'Direct Prospect'}
                </p>
                <div className="text-xs text-slate-700 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{activeConversation.customerName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{activeConversation.customerEmail}</span>
                  </div>
                  {activeConversation.customerPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{activeConversation.customerPhone}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 space-y-2.5">
              <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Assigned Specialist
              </h2>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#EEF1F6] text-[#244A70] border border-[#DCE3EC] flex items-center justify-center text-xs font-bold shrink-0">
                  {activeConversation.assignedToName?.charAt(0) || 'S'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#17263A] truncate">
                    {activeConversation.assignedToName || 'System Admin'}
                  </p>
                  <p className="text-xs text-slate-600 truncate mt-0.5">
                    {activeConversation.assignedToEmail || 'sales@alsm.dev'}
                  </p>
                </div>
              </div>
            </div>

            {activeConversation.leadId ? (
              <div className="mt-auto p-4 space-y-3 bg-white">
                <div className="flex items-center gap-2.5 text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold">Converted to CRM Lead</p>
                    <p className="text-xs text-emerald-700 font-mono truncate">ID: {activeConversation.leadId}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/sales/leads/${activeConversation.leadId}`)}
                  className="w-full h-9 flex items-center justify-center gap-1.5 px-3.5 text-xs font-bold bg-primary hover:bg-[#1b3855] text-white rounded-xl transition-colors cursor-pointer"
                >
                  <span>View Full Lead Details</span>
                </button>
              </div>
            ) : (
              <div className="mt-auto p-4 space-y-3 bg-white">
                <p className="text-xs font-medium text-slate-600 leading-relaxed">
                  This customer inquiry is not yet linked to a CRM opportunity.
                </p>
                <button
                  type="button"
                  onClick={() => setShowConvertModal(true)}
                  className="w-full h-9 flex items-center justify-center gap-1.5 px-3.5 text-xs font-bold bg-primary hover:bg-[#1b3855] text-white rounded-xl transition-all cursor-pointer"
                >
                  <span>Convert to Lead</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lead Dossier Overlay Drawer (Laptop & Mobile) */}
      {!isWideHub && dossierOpen && activeConversation && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Lead Dossier"
        >
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setDossierOpen(false)}
          />
          <div className="relative z-10 w-full max-w-sm bg-white h-full shadow-2xl border-l border-[#DCE3EC] flex flex-col">
            <div className="px-4 py-3 border-b border-[#DCE3EC] flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="text-sm font-bold text-[#17263A]">Lead Dossier</h3>
              <button
                type="button"
                onClick={() => setDossierOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Close Lead Dossier"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#DCE3EC]">
              <div className="p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#17263A]">
                  {activeConversation.companyName || 'Direct Prospect'}
                </p>
                <div className="text-xs text-slate-700 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{activeConversation.customerName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{activeConversation.customerEmail}</span>
                  </div>
                  {activeConversation.customerPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>{activeConversation.customerPhone}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-4 space-y-2.5">
                <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">Assigned Specialist</h4>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#EEF1F6] text-[#244A70] border border-[#DCE3EC] flex items-center justify-center text-xs font-bold shrink-0">
                    {activeConversation.assignedToName?.charAt(0) || 'S'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#17263A] truncate">
                      {activeConversation.assignedToName || 'System Admin'}
                    </p>
                    <p className="text-xs text-slate-600 truncate mt-0.5">
                      {activeConversation.assignedToEmail || 'sales@alsm.dev'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-4 space-y-3">
                {activeConversation.leadId ? (
                  <>
                    <div className="flex items-center gap-2.5 text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold">Converted to CRM Lead</p>
                        <p className="text-xs text-emerald-700 font-mono truncate">ID: {activeConversation.leadId}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/sales/leads/${activeConversation.leadId}`)}
                      className="w-full h-9 flex items-center justify-center gap-1.5 px-3.5 text-xs font-bold bg-primary hover:bg-[#1b3855] text-white rounded-xl transition-colors cursor-pointer"
                    >
                      <span>View Full Lead Details</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-medium text-slate-600 leading-relaxed">
                      This customer inquiry is not yet linked to a CRM opportunity.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDossierOpen(false);
                        setShowConvertModal(true);
                      }}
                      className="w-full h-9 flex items-center justify-center gap-1.5 px-3.5 text-xs font-bold bg-primary hover:bg-[#1b3855] text-white rounded-xl transition-all cursor-pointer"
                    >
                      <span>Convert to Lead</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Convert to Lead Modal */}
      {showConvertModal && activeConversation && (
        <ConvertConversationToLeadModal
          conversation={activeConversation}
          isOpen={showConvertModal}
          onClose={() => setShowConvertModal(false)}
          onSuccess={handleConvertSuccess}
        />
      )}

      {/* New Conversation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl border border-[#DCE3EC] shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE3EC]">
              <h2 className="text-base font-bold text-[#17263A]">Start New Conversation</h2>
              <button
                onClick={() => setShowNewModal(false)}
                className="text-[#8491A3] hover:text-[#17263A] font-bold text-lg cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form noValidate onSubmit={handleCreateNewConversation} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">
                  Subject / Topic *
                </label>
                <input
                  type="text"
                  required
                  value={modalForm.title}
                  onChange={(e) => setModalForm({ ...modalForm, title: e.target.value })}
                  placeholder="e.g. Modernization Architecture Inquiry"
                  className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg outline-none focus:border-focus"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#17263A] mb-1">
                    Contact Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalForm.customerName}
                    onChange={(e) => setModalForm({ ...modalForm, customerName: e.target.value })}
                    placeholder="Full name"
                    className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg outline-none focus:border-focus"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17263A] mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={modalForm.companyName}
                    onChange={(e) => setModalForm({ ...modalForm, companyName: e.target.value })}
                    placeholder="Company"
                    className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg outline-none focus:border-focus"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">
                  Customer Email *
                </label>
                <input
                  type="email"
                  required
                  value={modalForm.customerEmail}
                  onChange={(e) => setModalForm({ ...modalForm, customerEmail: e.target.value })}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg outline-none focus:border-focus"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#17263A] mb-1">
                  Initial Message
                </label>
                <textarea
                  rows={3}
                  value={modalForm.initialMessage}
                  onChange={(e) => setModalForm({ ...modalForm, initialMessage: e.target.value })}
                  placeholder="First message or internal onboarding memo..."
                  className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-[#DCE3EC] rounded-lg outline-none focus:border-focus"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#DCE3EC]">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-primary text-white hover:bg-primary-hover rounded-lg cursor-pointer shadow-xs"
                >
                  Create Conversation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ConversationsPage;
