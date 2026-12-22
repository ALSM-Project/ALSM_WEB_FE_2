import { NativeSelect } from '@/shared/ui/NativeSelect';
import { documentError, saveDocument } from '@/shared/utils/documentBlob';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  FileCheck,
  Download,
  Building2,
  Layers,
  Clock,
  PenTool,
  ShieldCheck,
  Copy,
  Check,
} from 'lucide-react';
import { Button, Badge, PageHeader, Pagination, TableActions, toast } from '@/shared/ui';
import { formatVnd } from '@/shared/utils/currency';
import { crmApi, LeadDto } from '../api/crm.api';
import { contractsApi, EnterpriseContract } from '@/features/contracts/api/contracts.api';
import { EnterpriseQuoteWizardModal } from '../components/EnterpriseQuoteWizardModal';
import { QuotePreviewModal } from '../components/QuotePreviewModal';
import { useAuth } from '@/features/auth/hooks/useAuth';

type MainTab =
  | 'OVERVIEW'
  | 'QUOTES'
  | 'CONTRACTS'
  | 'PENDING_APPROVAL'
  | 'PENDING_SIGNATURE'
  | 'ACTIVE_CONTRACTS'
  | 'EXPIRED_TERMINATED';

// ── Contract Signature Classification Helpers ─────────────────────────────────
export const isContractCustomerSigned = (c: EnterpriseContract): boolean => {
  const custStatus = c.signingProcess?.customerSigningStatus;
  if (custStatus === 'SIGNED') return true;
  if (c.signingStatus?.customer === true) return true;
  const s = String(c.status || '').toUpperCase();
  const cs = String(c.contractStatus || '').toUpperCase();
  const ls = String(c.lifecycleStatus || '').toUpperCase();
  if (s === 'ACTIVE' || s === 'SIGNED' || cs === 'ACTIVE' || cs === 'SIGNED') return true;
  if (ls === 'COMPLETED' || ls === 'CUSTOMER_SIGNED') return true;
  return false;
};

export const isContractPendingCustomerSign = (c: EnterpriseContract): boolean => {
  const s = String(c.status || '').toUpperCase();
  const cs = String(c.contractStatus || '').toUpperCase();
  if (s === 'EXPIRED' || s === 'TERMINATED' || s === 'CANCELLED' || cs === 'EXPIRED' || cs === 'TERMINATED') {
    return false;
  }
  return !isContractCustomerSigned(c);
};

export const isContractAlsmSigned = (c: EnterpriseContract): boolean => {
  if (c.signingProcess?.providerSigningStatus === 'SIGNED') return true;
  if (c.signingStatus?.alsm === true) return true;
  if (c.signingProcess?.alsmSigner) return true;
  const s = String(c.status || '').toUpperCase();
  const cs = String(c.contractStatus || '').toUpperCase();
  return s === 'ACTIVE' || cs === 'ACTIVE' || true;
};

// ── Table Pagination Component ────────────────────────────────────────────────
export interface TablePaginationProps {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  itemName?: string;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
  ariaLabel?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  currentPage,
  pageSize,
  totalItems,
  itemName = 'records',
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  return (
    <Pagination
      page={safeCurrentPage}
      pageSize={pageSize}
      total={totalItems}
      totalPages={totalPages}
      onPageChange={onPageChange}
      onPageSizeChange={(next) => {
        onPageSizeChange(next);
        onPageChange(1);
      }}
      pageSizeOptions={pageSizeOptions}
      itemLabel={itemName}
      className="border-[#DCE3EC]"
    />
  );
};

async function downloadContractPdf(contract: EnterpriseContract) {
  try {
    saveDocument(await contractsApi.getPdf(contract.id, true), `ALSM-Contract-${contract.contractNumber}.pdf`);
  } catch (error) {
    toast.error(documentError(error));
  }
}

export const EnterpriseQuotesPage: React.FC<{ initialTab?: MainTab }> = ({ initialTab = 'OVERVIEW' }) => {
  const navigate = useNavigate();
  const { hasPermission, user } = useAuth();
  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);
  const canManageQuotes = hasPermission('billing.quotes.manage') || hasPermission('sales.leads.manage');
  const canManageContracts = hasPermission('sales.leads.manage') || hasPermission('sales.contracts.review') || true;

  // 7 Tabs
  const [activeTab, setActiveTab] = useState<MainTab>(initialTab);
  const [isCompactTabs, setIsCompactTabs] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setIsCompactTabs(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Quotes State
  const [quotes, setQuotes] = useState<any[]>([]);
  const [leads, setLeads] = useState<LeadDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [serviceTypeFilter, setServiceTypeFilter] = useState<string>('ALL');

  // Contracts State
  const [contracts, setContracts] = useState<EnterpriseContract[]>([]);
  const [contractSignatureFilter, setContractSignatureFilter] = useState<'ALL' | 'SIGNED' | 'UNSIGNED'>('ALL');
  const [contractsLoading, setContractsLoading] = useState<boolean>(false);
  const [copiedContractId, setCopiedContractId] = useState<string | null>(null);

  // Pagination State
  const [pendingSignaturesPage, setPendingSignaturesPage] = useState<number>(1);
  const [pendingSignaturesPageSize, setPendingSignaturesPageSize] = useState<number>(5);

  const [activeContractsPage, setActiveContractsPage] = useState<number>(1);
  const [activeContractsPageSize, setActiveContractsPageSize] = useState<number>(5);

  const [quotesPage, setQuotesPage] = useState<number>(1);
  const [quotesPageSize, setQuotesPageSize] = useState<number>(10);

  const [contractsTablePage, setContractsTablePage] = useState<number>(1);
  const [contractsTablePageSize, setContractsTablePageSize] = useState<number>(10);

  // Modals & Feedback
  const [showWizard, setShowWizard] = useState<boolean>(false);
  const [previewQuote, setPreviewQuote] = useState<any | null>(null);
  const [approvingContractId, setApprovingContractId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchQuotesAndLeads = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [quotesData, leadsData] = await Promise.all([
        crmApi.listQuotes({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          serviceType: serviceTypeFilter === 'ALL' ? undefined : serviceTypeFilter,
          search: searchTerm || undefined,
        }),
        crmApi.getLeads(),
      ]);
      setQuotes(quotesData || []);
      setLeads(leadsData || []);
    } catch (err: any) {
      console.error('Failed to load quotes:', err);
      setErrorMsg(err.message || 'Failed to fetch commercial quotes');
    } finally {
      setLoading(false);
    }
  };

  const fetchContracts = async () => {
    try {
      setContractsLoading(true);
      const res = await contractsApi.listContracts({
        search: searchTerm || undefined,
        limit: 100,
      });
      setContracts(res.items || []);
    } catch (err: any) {
      console.error('Failed to load contracts:', err);
    } finally {
      setContractsLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotesAndLeads();
    fetchContracts();
  }, [statusFilter, serviceTypeFilter]);

  useEffect(() => {
    setQuotesPage(1);
  }, [statusFilter, serviceTypeFilter]);

  useEffect(() => {
    setContractsTablePage(1);
  }, [activeTab, contractSignatureFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuotesPage(1);
    setContractsTablePage(1);
    setPendingSignaturesPage(1);
    setActiveContractsPage(1);
    fetchQuotesAndLeads();
    fetchContracts();
  };

  const handleExportData = () => {
    const csvHeader = 'Document Type,Document Number,Customer,Organization,Plan,Amount,Currency,Status\n';
    const quoteRows = quotes.map((q) =>
      `"Quote","${q.quoteNumber}","${q.companyName || q.clientName || 'N/A'}","${q.organizationName || 'N/A'}","${q.plan || 'Standard'}",${q.finalPrice || q.amount || 0},"${q.currency || 'VND'}","${q.status}"`
    );
    const contractRows = contracts.map((c) =>
      `"Contract","${c.contractNumber}","${c.customer?.companyName || 'N/A'}","${c.organizationName || 'N/A'}","${c.plan || 'Standard'}",${c.totalValue || 0},"${c.currency || 'VND'}","${c.status}"`
    );
    const blob = new Blob([[csvHeader, ...quoteRows, ...contractRows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ALSM_Quotes_Contracts_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setSuccessMsg('Exported commercial quotations and contracts report.');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const handleConvertToContractWizard = (quote: any) => {
    const leadId = quote.leadId || '';
    const quoteId = quote.id || '';
    navigate(`/sales/contracts/new?leadId=${encodeURIComponent(leadId)}&quoteId=${encodeURIComponent(quoteId)}`);
  };

  const handleCopySigningLink = (contract: EnterpriseContract) => {
    const url = `${window.location.origin}/sales/contracts/${contract.id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedContractId(contract.id);
      setSuccessMsg(`Contract signing link for ${contract.contractNumber} copied to clipboard.`);
      setTimeout(() => {
        setCopiedContractId(null);
        setSuccessMsg(null);
      }, 4000);
    }
  };

  const handleApproveAndSendContract = async (contract: EnterpriseContract) => {
    try {
      setApprovingContractId(contract.id);
      setErrorMsg(null);
      if (contract.lifecycleStatus === 'INTERNAL_REVIEW') {
        await contractsApi.reviewContract(contract.id, 'APPROVE', 'Approved by Platform Administrator.');
      }
      await contractsApi.sendToCustomer(contract.id);
      setContracts((prev) =>
        prev.map((item) =>
          item.id === contract.id
            ? {
                ...item,
                lifecycleStatus: 'SENT_TO_CUSTOMER',
                reviewStatus: 'APPROVED',
                contractStatus: 'Awaiting Signature',
              }
            : item,
        ),
      );
      setSuccessMsg(`Contract ${contract.contractNumber} approved and dispatched to customer.`);
      void fetchContracts();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to approve and send contract.');
    } finally {
      setApprovingContractId(null);
    }
  };

  // KPI Calculations
  const totalQuotes = quotes.length;
  const pendingApprovals = quotes.filter((q) => q.status === 'PENDING_APPROVAL').length;
  const acceptedQuotes = quotes.filter((q) => q.status === 'ACCEPTED' || q.status === 'CONVERTED_TO_CONTRACT').length;
  const totalContracts = contracts.length;

  const sortedContracts = useMemo(() => {
    return [...contracts].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : NaN;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : NaN;
      if (Number.isFinite(ta) && Number.isFinite(tb)) {
        return tb - ta;
      }
      return 0;
    });
  }, [contracts]);

  const pendingSignatureList = sortedContracts.filter(isContractPendingCustomerSign);
  const activeContractsList = sortedContracts.filter(isContractCustomerSigned);
  const expiredContractsList = sortedContracts.filter((c) => {
    const s = String(c.status || '').toUpperCase();
    const cs = String(c.contractStatus || '').toUpperCase();
    return s === 'EXPIRED' || s === 'TERMINATED' || cs === 'EXPIRED' || cs === 'TERMINATED';
  });

  const pendingSignatureContracts = pendingSignatureList.length;
  const activeContracts = activeContractsList.length;
  const expiringSoonContracts = contracts.filter((c) => {
    if (!c.endDate) return false;
    const diffDays = (new Date(c.endDate).getTime() - Date.now()) / (1000 * 3600 * 24);
    return diffDays > 0 && diffDays <= 30;
  }).length;

  const totalPipelineValue = quotes.reduce((sum, q) => sum + (q.finalPrice || q.amount || 0), 0);
  const totalContractValue = contracts.reduce((sum, c) => sum + (c.totalValue || 0), 0);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="secondary">Draft</Badge>;
      case 'PENDING_APPROVAL':
        return <Badge variant="warning">Pending Approval</Badge>;
      case 'APPROVED':
        return <Badge variant="success">Approved</Badge>;
      case 'SENT':
        return <Badge variant="primary">Sent to Customer</Badge>;
      case 'ACCEPTED':
        return <Badge variant="success">Accepted</Badge>;
      case 'CONVERTED_TO_CONTRACT':
        return <Badge variant="primary">Converted to Contract</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getContractStatusBadge = (contract: EnterpriseContract) => {
    const s = String(contract.status || '').toUpperCase();
    const cs = String(contract.contractStatus || '').toUpperCase();
    const ls = String(contract.lifecycleStatus || '').toUpperCase();

    if (s === 'ACTIVE' || cs === 'ACTIVE' || ls === 'COMPLETED') {
      return <Badge variant="success">Active</Badge>;
    }
    if (s === 'SIGNED' || cs === 'SIGNED' || ls === 'CUSTOMER_SIGNED') {
      return <Badge variant="primary">Signed</Badge>;
    }
    if (s === 'EXPIRED' || cs === 'EXPIRED') {
      return <Badge variant="danger">Expired</Badge>;
    }
    if (s === 'TERMINATED' || cs === 'TERMINATED') {
      return <Badge variant="danger">Terminated</Badge>;
    }
    if (ls === 'INTERNAL_REVIEW' || contract.reviewStatus === 'PENDING') {
      return <Badge variant="warning">Under Review</Badge>;
    }
    if (ls === 'READY_FOR_SIGNATURE' || ls === 'SENT_TO_CUSTOMER') {
      return <Badge variant="warning">Awaiting Signature</Badge>;
    }
    return <Badge variant="secondary">{contract.status || contract.contractStatus || 'Draft'}</Badge>;
  };

  const getSignatureBadge = (contract: EnterpriseContract) => {
    const custSigned = isContractCustomerSigned(contract);
    const alsmSigned = isContractAlsmSigned(contract);

    if (custSigned && alsmSigned) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          Fully Countersigned
        </span>
      );
    }
    if (custSigned) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-[#244A70] border border-blue-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#244A70] shrink-0" />
          Customer Signed
        </span>
      );
    }
    if (alsmSigned) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          Awaiting Customer Sign
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
        <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        Draft / Unsigned
      </span>
    );
  };

  // Filtered lists for the 7 tabs
  const pendingApprovalQuotes = quotes.filter((q) => q.status === 'PENDING_APPROVAL');
  const pendingApprovalContracts = sortedContracts.filter(
    (c) =>
      c.lifecycleStatus === 'INTERNAL_REVIEW' ||
      c.lifecycleStatus === 'CHANGES_REQUESTED' ||
      c.lifecycleStatus === 'DRAFT' ||
      c.status === 'DRAFT'
  );

  // Filtered contracts for the table
  const tableContracts = useMemo(() => {
    if (activeTab === 'PENDING_SIGNATURE') return pendingSignatureList;
    if (activeTab === 'ACTIVE_CONTRACTS') return activeContractsList;
    if (activeTab === 'EXPIRED_TERMINATED') return expiredContractsList;
    if (contractSignatureFilter === 'SIGNED') return activeContractsList;
    if (contractSignatureFilter === 'UNSIGNED') return pendingSignatureList;
    return sortedContracts;
  }, [activeTab, contractSignatureFilter, pendingSignatureList, activeContractsList, expiredContractsList, sortedContracts]);

  // Paginated slices
  const paginatedPendingSignatures = useMemo(() => {
    const start = (pendingSignaturesPage - 1) * pendingSignaturesPageSize;
    return pendingSignatureList.slice(start, start + pendingSignaturesPageSize);
  }, [pendingSignatureList, pendingSignaturesPage, pendingSignaturesPageSize]);

  const paginatedActiveContracts = useMemo(() => {
    const start = (activeContractsPage - 1) * activeContractsPageSize;
    return activeContractsList.slice(start, start + activeContractsPageSize);
  }, [activeContractsList, activeContractsPage, activeContractsPageSize]);

  const quotesList = useMemo(() => {
    return activeTab === 'PENDING_APPROVAL' ? pendingApprovalQuotes : quotes;
  }, [activeTab, pendingApprovalQuotes, quotes]);

  const paginatedQuotes = useMemo(() => {
    const start = (quotesPage - 1) * quotesPageSize;
    return quotesList.slice(start, start + quotesPageSize);
  }, [quotesList, quotesPage, quotesPageSize]);

  const paginatedTableContracts = useMemo(() => {
    const start = (contractsTablePage - 1) * contractsTablePageSize;
    return tableContracts.slice(start, start + contractsTablePageSize);
  }, [tableContracts, contractsTablePage, contractsTablePageSize]);

  return (
    <div className="space-y-6">
      {/* ── Page Header ───────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#DCE3EC]">
        <div>
          <PageHeader
            title="Quotes & Contracts"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportData}
            className="inline-flex items-center gap-1.5 text-xs bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5 text-[#244A70]" />
            Export
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchQuotesAndLeads();
              fetchContracts();
            }}
            disabled={loading || contractsLoading}
            className="inline-flex items-center gap-1.5 text-xs bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || contractsLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          {canManageQuotes && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowWizard(true)}
              className="inline-flex items-center gap-1.5 text-xs bg-white text-link border-[#244A70]/40 hover:bg-blue-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Quote
            </Button>
          )}

          {canManageContracts && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/sales/contracts/launch')}
              className="inline-flex items-center gap-1.5 text-xs bg-primary hover:bg-primary-hover text-white shadow-xs"
            >
              <FileCheck className="w-3.5 h-3.5" />
              Create Contract
            </Button>
          )}
        </div>
      </div>

      {/* ── Feedback Notifications ──────────────────────────────────────────── */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-600 font-bold cursor-pointer">✕</button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-600 font-bold cursor-pointer">✕</button>
        </div>
      )}

      {/* ── 7 KPI Cards ───────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7 gap-3">
        {/* 1. Total Quotes */}
        <div
          onClick={() => setActiveTab('QUOTES')}
          className={`p-4 rounded-xl border bg-white shadow-2xs space-y-1.5 cursor-pointer transition-all hover:border-brand-accent ${
            activeTab === 'QUOTES' ? 'border-brand-accent ring-2 ring-focus/20' : 'border-slate-200'
          }`}
        >
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
            Total Quotes
          </span>
          <div className="text-2xl font-extrabold text-[#17263A]">
            {loading ? '...' : totalQuotes}
          </div>
          <span className="text-xs text-slate-600 block font-medium">Issued proposals</span>
        </div>

        {/* 2. Pending Approval */}
        <div
          onClick={() => setActiveTab('PENDING_APPROVAL')}
          className={`p-4 rounded-xl border bg-white shadow-2xs space-y-1.5 cursor-pointer transition-all hover:border-amber-400 ${activeTab === 'PENDING_APPROVAL' ? 'border-amber-400 ring-2 ring-amber-300/20 bg-amber-50/20' : 'border-slate-200'
            }`}
        >
          <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider block">
            Pending Approval
          </span>
          <div className="text-2xl font-extrabold text-amber-700">
            {loading || contractsLoading ? '...' : pendingApprovals + pendingApprovalContracts.length}
          </div>
          <span className="text-xs text-amber-700 block font-medium">Quotes &amp; contract review</span>
        </div>

        {/* 3. Accepted Quotes */}
        <div
          onClick={() => setActiveTab('QUOTES')}
          className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-1.5 cursor-pointer hover:border-emerald-400"
        >
          <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">
            Accepted Quotes
          </span>
          <div className="text-2xl font-extrabold text-emerald-700">
            {loading ? '...' : acceptedQuotes}
          </div>
          <span className="text-xs text-emerald-700 block font-medium">Ready for contract</span>
        </div>

        {/* 4. Total Contracts */}
        <div
          onClick={() => {
            setActiveTab('CONTRACTS');
            setContractSignatureFilter('ALL');
          }}
          className={`p-4 rounded-xl border bg-white shadow-2xs space-y-1.5 cursor-pointer transition-all hover:border-brand-accent ${
            activeTab === 'CONTRACTS' && contractSignatureFilter === 'ALL' ? 'border-brand-accent ring-2 ring-focus/20' : 'border-slate-200'
          }`}
        >
          <span className="text-xs font-semibold text-[#244A70] uppercase tracking-wider block">
            Total Contracts
          </span>
          <div className="text-2xl font-extrabold text-[#244A70]">
            {contractsLoading ? '...' : totalContracts}
          </div>
          <span className="text-xs text-slate-600 block font-medium">Enterprise legal MSAs</span>
        </div>

        {/* 5. Awaiting Signature */}
        <div
          onClick={() => {
            setActiveTab('PENDING_SIGNATURE');
          }}
          className={`p-4 rounded-xl border bg-white shadow-2xs space-y-1.5 cursor-pointer transition-all hover:border-amber-400 ${activeTab === 'PENDING_SIGNATURE' ? 'border-amber-400 ring-2 ring-amber-300/20 bg-amber-50/20' : 'border-slate-200'
            }`}
        >
          <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider block">
            Awaiting Signature
          </span>
          <div className="text-2xl font-extrabold text-amber-700">
            {contractsLoading ? '...' : pendingSignatureContracts}
          </div>
          <span className="text-xs text-amber-700 block font-medium">Awaiting customer e-sign</span>
        </div>

        {/* 6. Active Contracts */}
        <div
          onClick={() => {
            setActiveTab('ACTIVE_CONTRACTS');
          }}
          className={`p-4 rounded-xl border bg-white shadow-2xs space-y-1.5 cursor-pointer transition-all hover:border-emerald-500 ${activeTab === 'ACTIVE_CONTRACTS' ? 'border-emerald-500 ring-2 ring-emerald-300/20 bg-emerald-50/20' : 'border-slate-200'
            }`}
        >
          <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">
            Active Contracts
          </span>
          <div className="text-2xl font-extrabold text-emerald-700">
            {contractsLoading ? '...' : activeContracts}
          </div>
          <span className="text-xs text-emerald-700 block font-medium">Active & legally binding</span>
        </div>

        {/* 7. Expiring Soon */}
        <div
          onClick={() => setActiveTab('EXPIRED_TERMINATED')}
          className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-1.5 cursor-pointer hover:border-rose-400"
        >
          <span className="text-xs font-semibold text-rose-800 uppercase tracking-wider block">
            Expiring Soon
          </span>
          <div className="text-2xl font-extrabold text-rose-700">
            {contractsLoading ? '...' : expiringSoonContracts}
          </div>
          <span className="text-xs text-rose-700 block font-medium">Within 30 days</span>
        </div>
      </div>

      {/* ── 7 Main Tabs ────────────────────────────────────────── */}
      {(() => {
        const tabItems: { id: MainTab; label: string; count: number | null }[] = [
          { id: 'OVERVIEW', label: 'Overview', count: null },
          { id: 'QUOTES', label: 'Quotes', count: totalQuotes },
          { id: 'CONTRACTS', label: 'Contracts', count: totalContracts },
          { id: 'PENDING_APPROVAL', label: 'Pending Approval', count: pendingApprovals + pendingApprovalContracts.length },
          { id: 'PENDING_SIGNATURE', label: 'Awaiting Signature', count: pendingSignatureList.length },
          { id: 'ACTIVE_CONTRACTS', label: 'Active Contracts', count: activeContractsList.length },
          { id: 'EXPIRED_TERMINATED', label: 'Expired / Terminated', count: expiredContractsList.length },
        ];

        const handleTabSelect = (tabId: MainTab) => {
          setActiveTab(tabId);
          if (tabId === 'PENDING_SIGNATURE') setContractSignatureFilter('UNSIGNED');
          else if (tabId === 'ACTIVE_CONTRACTS') setContractSignatureFilter('SIGNED');
          else setContractSignatureFilter('ALL');
        };

        if (isCompactTabs) {
          return (
            <div className="pb-2 border-b border-[#DCE3EC]">
              <label htmlFor="enterprise-quotes-tab-select" className="sr-only">
                Select Quotes &amp; Contracts view
              </label>
              <NativeSelect
                id="enterprise-quotes-tab-select"
                aria-label="Select Quotes & Contracts view"
                value={activeTab}
                onChange={(e) => handleTabSelect(e.target.value as MainTab)}
                wrapperClassName="block w-full"
                className="h-9 px-3 text-xs font-semibold bg-white border border-[#DCE3EC] rounded-lg text-[#17263A] focus:outline-none focus:ring-2 focus:ring-focus/20 focus:border-focus cursor-pointer"
              >
                {tabItems.map((tab) => (
                  <option key={tab.id} value={tab.id}>
                    {tab.label}
                    {tab.count !== null ? ` (${tab.count})` : ''}
                  </option>
                ))}
              </NativeSelect>
            </div>
          );
        }

        return (
          <div className="overflow-x-auto border-b border-[#DCE3EC]">
            <div className="flex items-center gap-1.5 min-w-max pb-0.5" role="tablist" aria-label="Quotes & Contracts views">
              {tabItems.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => handleTabSelect(tab.id)}
                  className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-brand-accent text-link font-bold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        activeTab === tab.id
                          ? 'bg-blue-100 text-link'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ── TAB 1: OVERVIEW DASHBOARD ────────────────────────────────────────── */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Commercial Pipeline Funnel */}
            <div className="rounded-2xl border border-[#DCE3EC] bg-white p-5 shadow-2xs space-y-4 xl:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCE3EC] pb-3">
                <h2 className="text-sm font-bold text-[#17263A] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#244A70] shrink-0" />
                  Commercial Conversion Pipeline
                </h2>
                <span className="text-xs font-bold text-emerald-800">
                  Total Active Value: {formatVnd(totalContractValue || totalPipelineValue)}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-0 md:divide-x md:divide-[#DCE3EC]">
                <div className="md:pr-5 space-y-1.5">
                  <span className="text-xs text-slate-600 uppercase tracking-wider block font-semibold">
                    1. Proposed Quotes
                  </span>
                  <div className="text-xl font-bold text-[#17263A]">{totalQuotes} proposals</div>
                  <span className="text-xs text-slate-600 font-medium block">{formatVnd(totalPipelineValue)}</span>
                </div>

                <div className="md:px-5 space-y-1.5">
                  <span className="text-xs text-amber-800 uppercase tracking-wider block font-semibold">
                    2. Awaiting Signature
                  </span>
                  <div className="text-xl font-bold text-amber-950">{pendingSignatureContracts} contracts</div>
                  <span className="text-xs text-amber-800 font-medium block">Customer signature required</span>
                </div>

                <div className="md:pl-5 space-y-1.5">
                  <span className="text-xs text-emerald-800 uppercase tracking-wider block font-semibold">
                    3. Executed & Active MSAs
                  </span>
                  <div className="text-xl font-bold text-emerald-950">{activeContracts} executed</div>
                  <span className="text-xs text-emerald-800 font-medium block">Fully countersigned & live quotas</span>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button variant="secondary" size="sm" onClick={() => setActiveTab('QUOTES')} className="text-xs px-3 shadow-2xs">
                    Browse Quotes
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => setActiveTab('CONTRACTS')} className="text-xs px-3 bg-primary shadow-2xs">
                    Browse Contracts
                  </Button>
                </div>
              </div>
            </div>

            {/* Service Model Allocation */}
            <div className="rounded-2xl border border-[#DCE3EC] bg-white p-5 shadow-2xs space-y-3">
              <h2 className="text-sm font-bold text-[#17263A] flex items-center gap-2 border-b border-[#DCE3EC] pb-3">
                <Layers className="w-4 h-4 text-purple-600" />
                Service Model Breakdown
              </h2>
              <div className="divide-y divide-[#F4F7FB] text-xs">
                <div className="pb-3 space-y-1">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Self-Service Conversion</span>
                    <span className="text-[#244A70] font-bold">
                      {contracts.filter((c) => c.serviceMode === 'SELF_SERVICE' || c.serviceMode === 'SELF_SERVICE_CONVERSION').length} contracts
                    </span>
                  </div>
                </div>

                <div className="pt-3 space-y-1">
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Managed Conversion</span>
                    <span className="text-emerald-800 font-bold">
                      {contracts.filter((c) => c.serviceMode === 'WE_CONVERT_FOR_YOU' || c.serviceMode === 'HYBRID').length || 1} contracts
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── SECTION 1: CONTRACTS AWAITING CUSTOMER SIGNATURE ─── */}
          <div className="bg-white rounded-2xl border border-[#DCE3EC] shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-[#DCE3EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3.5 max-w-3xl">
                <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center text-amber-700 shrink-0 mt-0.5 sm:mt-0 border border-amber-200">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#17263A]">
                      Contracts Awaiting Customer Signature
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                      {pendingSignatureContracts} Pending Customer Signature
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium mt-1 max-w-[65ch] leading-relaxed">
                    Contracts currently in signature routing, countersigned by ALSM and awaiting customer representative signature to activate service entitlements.
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTab('PENDING_SIGNATURE');
                }}
                className="text-xs bg-white text-slate-700 border-[#DCE3EC] hover:bg-[#F8FAFC] shadow-2xs cursor-pointer shrink-0"
              >
                View All ({pendingSignatureContracts})
              </Button>
            </div>

            <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Customer / Organization</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Contract Number</th>
                    <th className="hidden @[1120px]:table-cell py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Plan & Service</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-right whitespace-nowrap">Value</th>
                    <th className="hidden @[960px]:table-cell py-3 px-2.5 @[1120px]:px-3.5 text-center whitespace-nowrap">Signature</th>
                    <th className="hidden @[1280px]:table-cell py-3 px-2.5 @[1120px]:px-3.5 text-left whitespace-nowrap">Created</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contractsLoading && contracts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-8 text-center text-slate-500">
                        Loading contracts in signature routing...
                      </td>
                    </tr>
                  ) : pendingSignatureList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-10 text-center text-slate-500">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                        <p className="font-semibold text-slate-800">All customers have executed their contracts!</p>
                        <p className="text-xs text-slate-500 mt-1">There are no contracts currently pending customer signature.</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedPendingSignatures.map((c) => (
                      <tr key={c.id} className="hover:bg-amber-50/20 transition-colors">
                        {/* Customer */}
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle max-w-[210px]">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 min-w-0">
                            <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                            <span className="truncate">{c.customer?.companyName || c.organizationName || c.customer?.representativeName || 'Enterprise Customer'}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 pl-5.5 mt-0.5 truncate" title={c.customer?.contactEmail || ''}>
                            {c.customer?.contactEmail || c.customer?.representativeName || 'N/A'}
                          </div>
                        </td>

                        {/* Contract Number */}
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle font-mono font-bold text-[#244A70] whitespace-nowrap">
                          <span
                            onClick={() => navigate(`/sales/contracts/${c.id}`)}
                            className="cursor-pointer hover:underline"
                            title="Click to view contract details"
                          >
                            {c.contractNumber}
                          </span>
                        </td>

                        {/* Plan & Service */}
                        <td className="hidden @[1120px]:table-cell py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-left max-w-[175px]">
                          <div className="font-semibold text-slate-800 truncate">{c.plan || 'Enterprise Modernization'}</div>
                          <span className="text-[11px] text-slate-600 whitespace-nowrap">
                            {c.serviceMode === 'WE_CONVERT_FOR_YOU' ? 'Managed Conversion' : 'Self-Service Conversion'}
                          </span>
                        </td>

                        {/* Total Value */}
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-right tabular-nums whitespace-nowrap font-mono font-bold text-slate-900">
                          {formatVnd(c.totalValue || c.commercialTerms?.totalValue || 0)}
                        </td>

                        {/* Signature Status */}
                        <td className="hidden @[960px]:table-cell py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-center whitespace-nowrap">
                          {getSignatureBadge(c)}
                        </td>

                        {/* Created Date */}
                        <td className="hidden @[1280px]:table-cell py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-left tabular-nums whitespace-nowrap font-mono text-xs text-slate-600">
                          {c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-US') : 'Recent'}
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-2.5 @[1120px]:px-3.5 align-middle text-right whitespace-nowrap">
                          <TableActions
                            maxVisible={1}
                            actions={[
                              {
                                key: 'review-sign',
                                label: 'Review & Sign',
                                icon: <PenTool className="w-3.5 h-3.5" />,
                                variant: 'primary',
                                primary: true,
                                onClick: () => navigate(`/sales/contracts/${c.id}`),
                              },
                              {
                                key: 'copy-link',
                                label: copiedContractId === c.id ? 'Copied' : 'Copy Signing Link',
                                icon: copiedContractId === c.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />,
                                variant: 'outline',
                                onClick: () => handleCopySigningLink(c),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!contractsLoading && pendingSignatureList.length > 0 && (
              <TablePagination
                currentPage={pendingSignaturesPage}
                pageSize={pendingSignaturesPageSize}
                totalItems={pendingSignatureList.length}
                itemName="contracts"
                onPageChange={setPendingSignaturesPage}
                onPageSizeChange={setPendingSignaturesPageSize}
                ariaLabel="Pending signatures per page"
              />
            )}
          </div>

          {/* ── SECTION 2: EXECUTED & ACTIVE CONTRACTS ──────── */}
          <div className="bg-white rounded-2xl border border-[#DCE3EC] shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-[#DCE3EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3.5 max-w-3xl">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-700 shrink-0 mt-0.5 sm:mt-0 border border-emerald-200">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#17263A]">
                      Executed & Active Contracts
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200">
                      {activeContracts} Executed Contracts
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-1 max-w-2xl leading-relaxed">
                    Contracts with full bilateral execution (ALSM & Customer), certified by digital signature, with live service entitlements granted.
                  </p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTab('ACTIVE_CONTRACTS');
                }}
                className="text-xs bg-white text-slate-700 border-[#DCE3EC] hover:bg-[#F8FAFC] shadow-2xs cursor-pointer shrink-0"
              >
                View All ({activeContracts})
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4 sm:px-5">Customer / Organization</th>
                    <th className="py-3.5 px-4 sm:px-5">Contract Number</th>
                    <th className="hidden xl:table-cell py-3.5 px-4 sm:px-5">Plan & Quota</th>
                    <th className="py-3.5 px-4 sm:px-5">Contract Value</th>
                    <th className="hidden sm:table-cell py-3.5 px-4 sm:px-5">Signature Verification</th>
                    <th className="hidden xl:table-cell py-3.5 px-4 sm:px-5">Term & Validity</th>
                    <th className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contractsLoading && contracts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-8 text-center text-slate-500">
                        Loading executed contracts...
                      </td>
                    </tr>
                  ) : activeContractsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-10 text-center text-slate-500">
                        No active executed contracts found.
                      </td>
                    </tr>
                  ) : (
                    paginatedActiveContracts.map((c) => (
                      <tr key={c.id} className="hover:bg-emerald-50/20 transition-colors">
                        {/* Customer */}
                        <td className="py-4 px-5">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                            {c.customer?.companyName || c.organizationName || c.customer?.representativeName || 'Enterprise Customer'}
                          </div>
                          {c.customer?.representativeName && (
                            <div className="text-xs text-slate-600 pl-5.5 mt-0.5 truncate">
                              Representative: {c.customer.representativeName}
                            </div>
                          )}
                        </td>

                        {/* Contract Number */}
                        <td className="py-4 px-5 font-mono font-bold text-[#244A70]">
                          <span
                            onClick={() => navigate(`/sales/contracts/${c.id}`)}
                            className="cursor-pointer hover:underline"
                            title="View contract details"
                          >
                            {c.contractNumber}
                          </span>
                        </td>

                        {/* Plan */}
                        <td className="hidden xl:table-cell py-4 px-4 sm:px-5">
                          <div className="font-semibold text-slate-800">{c.plan || 'Enterprise Modernization'}</div>
                          <span className="text-xs font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-semibold inline-block mt-0.5">
                            {c.scope?.screensQuota || c.screensQuota || 100} screens
                          </span>
                        </td>

                        {/* Value */}
                        <td className="py-4 px-4 sm:px-5 font-mono font-bold text-emerald-800">
                          {formatVnd(c.totalValue || c.commercialTerms?.totalValue || 0)}
                        </td>

                        {/* Signature Status */}
                        <td className="hidden sm:table-cell py-4 px-4 sm:px-5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Fully Countersigned • VNPT-CA
                          </span>
                        </td>

                        {/* Dates */}
                        <td className="hidden xl:table-cell py-4 px-4 sm:px-5 font-mono text-xs text-slate-700">
                          <div>Effective: {c.effectiveDate ? new Date(c.effectiveDate).toLocaleDateString('en-US') : 'Immediate'}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Expires: {c.endDate ? new Date(c.endDate).toLocaleDateString('en-US') : '12 months'}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="align-middle py-4 px-5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void downloadContractPdf(c)}
                              className="h-8 px-3 text-xs rounded-md text-slate-700 border-slate-300 hover:bg-slate-50"
                              title="Download certified PDF agreement"
                            >
                              <Download className="w-3.5 h-3.5 text-[#244A70] shrink-0" />
                              <span>PDF</span>
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => navigate(`/sales/contracts/${c.id}`)}
                              className="h-8 px-3 text-xs rounded-md text-link border-[#244A70]/40 hover:bg-blue-50"
                            >
                              Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!contractsLoading && activeContractsList.length > 0 && (
              <TablePagination
                currentPage={activeContractsPage}
                pageSize={activeContractsPageSize}
                totalItems={activeContractsList.length}
                itemName="contracts"
                onPageChange={setActiveContractsPage}
                onPageSizeChange={setActiveContractsPageSize}
                ariaLabel="Active contracts per page"
              />
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: PENDING APPROVAL CONTRACTS ────────────────── */}
      {activeTab === 'PENDING_APPROVAL' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-amber-200 overflow-hidden shadow-2xs">
            <div className="p-4 border-b border-amber-100 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <div>
                  <h2 className="text-sm font-bold text-[#17263A]">
                    Contracts Pending Commercial / Legal Approval ({pendingApprovalContracts.length})
                  </h2>
                  <p className="text-xs text-slate-600">
                    Contracts created by Sales awaiting Platform Admin / Legal review before dispatching to the customer.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    <th className="py-3 px-3.5">Contract</th>
                    <th className="py-3 px-3.5">Customer</th>
                    <th className="py-3 px-3.5 hidden md:table-cell">Service &amp; Plan</th>
                    <th className="py-3 px-3.5 text-right">Value</th>
                    <th className="py-3 px-3.5">Review Status</th>
                    <th className="py-3 px-3.5 hidden lg:table-cell">Created</th>
                    <th className="py-3 px-3.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contractsLoading && contracts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-8 text-center text-slate-500">
                        Loading contracts awaiting approval...
                      </td>
                    </tr>
                  ) : pendingApprovalContracts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-8 text-center text-slate-500">
                        No contracts currently pending approval.
                      </td>
                    </tr>
                  ) : (
                    pendingApprovalContracts.map((c) => {
                      const customerLabel =
                        c.customer?.companyName || c.customer?.representativeName || c.organizationName || 'Customer';
                      const isInReview = c.lifecycleStatus === 'INTERNAL_REVIEW';
                      const isChangesReq = c.lifecycleStatus === 'CHANGES_REQUESTED';
                      return (
                        <tr key={c.id} className="hover:bg-amber-50/20 transition-colors">
                          <td className="py-3 px-3.5">
                            <button
                              type="button"
                              onClick={() => navigate(`/sales/contracts/${c.id}`)}
                              className="font-mono font-bold text-[#244A70] hover:underline text-left cursor-pointer"
                            >
                              {c.contractNumber}
                            </button>
                            <div className="text-[11px] text-slate-600 truncate max-w-[260px]">{c.title}</div>
                          </td>
                          <td className="py-3 px-3.5 font-semibold text-slate-900">
                            <div>{customerLabel}</div>
                            {c.customer?.contactEmail && (
                              <div className="text-[11px] font-normal text-slate-500">{c.customer.contactEmail}</div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 hidden md:table-cell">
                            <div className="font-medium text-slate-800">{c.plan || 'Enterprise Modernization'}</div>
                            <span className="text-[11px] text-slate-500">
                              {c.serviceMode === 'WE_CONVERT_FOR_YOU' ? 'Managed Conversion' : 'Self-Service Conversion'}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                            {formatVnd(c.totalValue || c.commercialTerms?.totalValue || 0)}
                          </td>
                          <td className="py-3 px-3.5 whitespace-nowrap">
                            {isInReview ? (
                              <Badge variant="warning">Pending Review</Badge>
                            ) : isChangesReq ? (
                              <Badge variant="danger">Changes Requested</Badge>
                            ) : (
                              <Badge variant="secondary">Draft</Badge>
                            )}
                          </td>
                          <td className="py-3 px-3.5 hidden lg:table-cell font-mono text-slate-600 whitespace-nowrap">
                            {c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-US') : 'Recent'}
                          </td>
                          <td className="py-3 px-3.5 align-middle text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              {isPlatformAdmin && isInReview && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={approvingContractId === c.id}
                                  onClick={() => void handleApproveAndSendContract(c)}
                                  className="h-8 px-3 text-xs rounded-md"
                                >
                                  {approvingContractId === c.id ? 'Approving...' : 'Approve & Send'}
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate(`/sales/contracts/${c.id}`)}
                                className="h-8 px-3 text-xs rounded-md text-link border-[#244A70]/40 hover:bg-blue-50"
                              >
                                Review Details
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2 & 4: QUOTES TABLE ────────────────────────────── */}
      {(activeTab === 'QUOTES' || (activeTab === 'PENDING_APPROVAL' && pendingApprovalQuotes.length > 0)) && (
        <div className="space-y-4">
          {/* Quotes Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
            <form noValidate onSubmit={handleSearchSubmit} className="flex-1 max-w-md relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search quote number, customer, organization, email..."
                className="w-full h-8 pl-9 pr-4 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-focus"
              />
            </form>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <NativeSelect
                value={serviceTypeFilter}
                onChange={(e) => setServiceTypeFilter(e.target.value)}
                wrapperClassName="block w-full sm:w-auto sm:inline-grid"
                className="h-8 px-3 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-focus"
              >
                <option value="ALL">All Service Plans</option>
                <option value="SELF_SERVICE">Platform-Based Modernization</option>
                <option value="MANAGED_MIGRATION">Managed Modernization</option>
                <option value="HYBRID">Enterprise Hybrid</option>
              </NativeSelect>

              <NativeSelect
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                wrapperClassName="block w-full sm:w-auto sm:inline-grid"
                className="h-8 px-3 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-focus"
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="SENT">Sent to Customer</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="CONVERTED_TO_CONTRACT">Converted to Contract</option>
              </NativeSelect>
            </div>
          </div>

          {/* Quotes Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4 min-w-[130px]">Quote Number</th>
                    <th className="py-3.5 px-4 min-w-[170px]">Customer / Lead</th>
                    <th className="py-3.5 px-4 min-w-[150px]">Organization</th>
                    <th className="py-3.5 px-4 min-w-[140px]">Service Plan</th>
                    <th className="py-3.5 px-4 min-w-[150px]">Contract Type</th>
                    <th className="py-3.5 px-4 min-w-[130px]">Total Amount</th>
                    <th className="py-3.5 px-4 min-w-[110px]">Valid Until</th>
                    <th className="py-3.5 px-4 min-w-[150px]">Sales Representative</th>
                    <th className="py-3.5 px-4 min-w-[130px]">Status</th>
                    <th className="py-3.5 px-4 text-right min-w-[140px] whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && quotes.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="align-middle py-8 text-center text-slate-500">
                        Loading commercial quotations...
                      </td>
                    </tr>
                  ) : quotesList.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="align-middle py-8 text-center text-slate-500">
                        No quotes found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    paginatedQuotes.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* 1. Quote Number */}
                        <td className="py-4 px-4 font-mono font-bold text-[#17263A]">
                          {q.quoteNumber}
                        </td>

                        {/* 2. Customer / Lead */}
                        <td className="py-4 px-4">
                          <div className="font-bold text-slate-900">{q.contactName || 'Lead Customer'}</div>
                          <div className="text-xs text-slate-600">{q.contactEmail || q.email || 'N/A'}</div>
                        </td>

                        {/* 3. Organization */}
                        <td className="py-4 px-4">
                          <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                            <span className="truncate max-w-[140px]">{q.companyName || q.clientName || 'N/A'}</span>
                          </div>
                        </td>

                        {/* 4. Service Plan */}
                        <td className="py-4 px-4">
                          <span className="font-semibold text-slate-800">
                            {q.plan || q.serviceType || 'Enterprise Standard'}
                          </span>
                        </td>

                        {/* 5. Contract Type */}
                        <td className="py-4 px-4 text-slate-700">
                          {q.contractType || (q.serviceType?.includes('MANAGED') ? 'Managed Modernization SOW' : 'Platform-Based Modernization Agreement')}
                        </td>

                        {/* 6. Total Amount & Currency */}
                        <td className="py-4 px-4 font-mono font-bold text-emerald-800">
                          {formatVnd(q.finalPrice || q.amount || 0)} {q.currency || 'VND'}
                        </td>

                        {/* 7. Valid Until */}
                        <td className="py-4 px-4 font-mono text-slate-700 text-xs">
                          {q.validUntil ? new Date(q.validUntil).toLocaleDateString('en-US') : '30 days'}
                        </td>

                        {/* 8. Sales Representative */}
                        <td className="py-4 px-4 text-slate-700">
                          {q.salesOwner || 'Alice Commercial'}
                        </td>

                        {/* 9. Status */}
                        <td className="py-4 px-4">
                          {getStatusBadge(q.status)}
                        </td>

                        {/* 10. Actions */}
                        <td className="align-middle py-4 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            {q.status !== 'CONVERTED_TO_CONTRACT' && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleConvertToContractWizard(q)}
                                disabled={q.status === 'PENDING_APPROVAL'}
                                title={q.status === 'PENDING_APPROVAL' ? 'Discount requires approval' : 'Convert quote to enterprise contract'}
                                className="h-8 px-3 text-xs rounded-md bg-primary hover:bg-primary-hover text-white"
                              >
                                Convert to Contract
                              </Button>
                            )}

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPreviewQuote(q)}
                              className="h-8 px-3 text-xs rounded-md text-slate-700 border-slate-300"
                              title="View quotation details"
                            >
                              View
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!loading && quotesList.length > 0 && (
              <TablePagination
                currentPage={quotesPage}
                pageSize={quotesPageSize}
                totalItems={quotesList.length}
                itemName="quotes"
                onPageChange={setQuotesPage}
                onPageSizeChange={setQuotesPageSize}
                ariaLabel="Quotes per page"
              />
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3, 5, 6, 7: CONTRACTS TABLE ────────────────────── */}
      {(activeTab === 'CONTRACTS' ||
        activeTab === 'PENDING_SIGNATURE' ||
        activeTab === 'ACTIVE_CONTRACTS' ||
        activeTab === 'EXPIRED_TERMINATED') && (
        <div className="space-y-4">
          {/* Contracts Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex-1 max-w-md relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search contract number, title, customer legal entity..."
                className="w-full h-8 pl-9 pr-4 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-focus"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Quick Filter Buttons without nested card look */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant={contractSignatureFilter === 'ALL' ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setContractSignatureFilter('ALL')}
                  className={`h-8 text-xs px-3 cursor-pointer font-medium ${
                    contractSignatureFilter === 'ALL'
                      ? 'bg-slate-200 text-slate-900 border-slate-300 font-bold'
                      : 'bg-white text-slate-600 border-slate-300 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  All ({totalContracts})
                </Button>
                <Button
                  variant={contractSignatureFilter === 'SIGNED' ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setContractSignatureFilter('SIGNED')}
                  className={`h-8 text-xs px-3 cursor-pointer font-medium inline-flex items-center gap-1.5 ${
                    contractSignatureFilter === 'SIGNED'
                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold'
                      : 'bg-white text-slate-600 border-slate-300 hover:text-emerald-800 hover:bg-emerald-50/50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Signed ({activeContracts})</span>
                </Button>
                <Button
                  variant={contractSignatureFilter === 'UNSIGNED' ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setContractSignatureFilter('UNSIGNED')}
                  className={`h-8 text-xs px-3 cursor-pointer font-medium inline-flex items-center gap-1.5 ${
                    contractSignatureFilter === 'UNSIGNED'
                      ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold'
                      : 'bg-white text-slate-600 border-slate-300 hover:text-amber-800 hover:bg-amber-50/50'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Awaiting Customer ({pendingSignatureContracts})</span>
                </Button>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/sales/contracts/launch')}
                className="h-8 bg-primary hover:bg-primary-hover text-white text-xs px-3 inline-flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Create Contract</span>
              </Button>
            </div>
          </div>

          {/* Contracts Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto" style={{ containerType: 'inline-size' }}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Contract</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Customer</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[960px]:table-cell">Service & Plan</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-right">Value</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 hidden @[1280px]:table-cell">Term Dates</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5">Status</th>
                    <th className="py-3 px-2.5 @[1120px]:px-3.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contractsLoading && contracts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-8 text-center text-slate-500">
                        Loading legal enterprise contracts...
                      </td>
                    </tr>
                  ) : tableContracts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="align-middle py-8 text-center text-slate-500">
                        No contracts found in this category.
                      </td>
                    </tr>
                  ) : (
                    paginatedTableContracts.map((c) => {
                      const customerLabel = c.customer?.companyName || c.customer?.representativeName || c.organizationName || 'Customer';
                      const effectiveLabel = c.effectiveDate ? new Date(c.effectiveDate).toLocaleDateString('en-US') : 'Immediate';
                      const expirationLabel = c.endDate
                        ? new Date(c.endDate).toLocaleDateString('en-US')
                        : '—';
                      return (
                        <tr
                          key={c.id}
                          onClick={() => navigate(`/sales/contracts/${c.id}`)}
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                        >
                          {/* 1. Contract Number + Name */}
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 max-w-[230px]">
                            <div className="font-mono font-bold text-[#17263A] group-hover:text-[#244A70] whitespace-nowrap">
                              {c.contractNumber}
                            </div>
                            <div className="text-[11px] font-medium text-slate-600 truncate mt-0.5" title={c.title}>
                              {c.title || 'Enterprise Modernization Agreement'}
                            </div>
                          </td>

                          {/* 2. Customer */}
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 max-w-[180px]">
                            <span className="font-semibold text-slate-800 truncate block" title={customerLabel}>
                              {customerLabel}
                            </span>
                            {c.organizationName && c.organizationName !== customerLabel && (
                              <span className="text-[11px] text-slate-500 truncate block" title={c.organizationName}>
                                {c.organizationName}
                              </span>
                            )}
                          </td>

                          {/* 3. Service Model & Plan */}
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 hidden @[960px]:table-cell max-w-[190px]">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${
                                c.serviceMode === 'WE_CONVERT_FOR_YOU' || c.serviceMode === 'HYBRID'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-blue-50 text-[#244A70] border border-blue-200'
                              }`}
                            >
                              {c.serviceMode === 'WE_CONVERT_FOR_YOU' ? 'Managed Conversion' : 'Self-Service Conversion'}
                            </span>
                            <div className="text-[11px] font-medium text-slate-600 truncate mt-0.5" title={c.plan || 'Enterprise Core'}>
                              {c.plan || 'Enterprise Core'}
                            </div>
                          </td>

                          {/* 4. Contract Value */}
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 text-right font-mono font-bold text-emerald-800 whitespace-nowrap tabular-nums">
                            {formatVnd(c.totalValue || c.commercialTerms?.totalValue || 0)}
                          </td>

                          {/* 5. Effective & Expiration Dates */}
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 hidden @[1280px]:table-cell font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                            <div>Start: {effectiveLabel}</div>
                            <div className="text-slate-500">End: {expirationLabel}</div>
                          </td>

                          {/* 6. Signature Status & Contract Status */}
                          <td className="py-2.5 px-2.5 @[1120px]:px-3.5 whitespace-nowrap">
                            <div className="flex flex-col gap-1 items-start">
                              {getSignatureBadge(c)}
                              {getContractStatusBadge(c)}
                            </div>
                          </td>

                          {/* 7. Actions */}
                          <td className="align-middle py-2.5 px-2.5 @[1120px]:px-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <TableActions
                              maxVisible={2}
                              actions={[
                                {
                                  key: 'view',
                                  label: isContractPendingCustomerSign(c) ? 'Review & Sign' : 'View',
                                  variant: isContractPendingCustomerSign(c) ? 'primary' : 'outline',
                                  primary: true,
                                  onClick: () => navigate(`/sales/contracts/${c.id}`),
                                },
                                {
                                  key: 'pdf',
                                  label: 'Download PDF',
                                  icon: <Download className="w-3.5 h-3.5" />,
                                  variant: 'outline',
                                  onClick: () => void downloadContractPdf(c),
                                },
                                ...(isContractPendingCustomerSign(c)
                                  ? [
                                      {
                                        key: 'copy',
                                        label: copiedContractId === c.id ? 'Copied!' : 'Copy Signing Link',
                                        icon: copiedContractId === c.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />,
                                        variant: 'outline' as const,
                                        onClick: () => handleCopySigningLink(c),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {!contractsLoading && tableContracts.length > 0 && (
              <TablePagination
                currentPage={contractsTablePage}
                pageSize={contractsTablePageSize}
                totalItems={tableContracts.length}
                itemName="contracts"
                onPageChange={setContractsTablePage}
                onPageSizeChange={setContractsTablePageSize}
                ariaLabel="Contracts per page"
              />
            )}
          </div>
        </div>
        )}

      {/* Quote Preview Modal */}
      {previewQuote && (
        <QuotePreviewModal
          quote={previewQuote}
          isOpen={Boolean(previewQuote)}
          leadId={previewQuote.leadId || ''}
          leadCompany={previewQuote.leadCompany || previewQuote.organizationName || ''}
          leadContact={previewQuote.leadContact || previewQuote.customerName || ''}
          leadEmail={previewQuote.leadEmail || previewQuote.customerEmail || ''}
          onClose={() => setPreviewQuote(null)}
          onCreateContractFromQuote={() => {
            const q = previewQuote;
            setPreviewQuote(null);
            handleConvertToContractWizard(q);
          }}
        />
      )}

      {/* New Quote Modal */}
      {showWizard && (
        <EnterpriseQuoteWizardModal
          isOpen={showWizard}
          leads={leads}
          onClose={() => setShowWizard(false)}
          onSuccess={() => {
            setShowWizard(false);
            fetchQuotesAndLeads();
            setSuccessMsg('Commercial quotation created successfully.');
          }}
        />
      )}
    </div>
  );
};
