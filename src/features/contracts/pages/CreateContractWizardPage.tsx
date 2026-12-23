import { NativeSelect } from '@/shared/ui/NativeSelect';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Building2,
  ShieldCheck,
  Zap,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  DollarSign,
  Lock,
  Monitor,
  Send,
} from 'lucide-react';
import { Button, Card, Badge, NumericInput, validateNumericDraft, commitNumericDraft, type NumericDraft } from '@/shared/ui';
import { contractsApi } from '../api/contracts.api';
import { PaymentScheduleBuilder, commercialTotal, initialSchedule, schedulePayload } from '../components/PaymentScheduleBuilder';
import type {
  CustomerDetails,
  ServiceScope,
  ContractClause,
  ContractMilestone,
} from '../api/contracts.api';
import { crmApi } from '@/features/crm/api/crm.api';
import { companyProfileApi } from '@/features/admin/api/companyProfile.api';
import { formatVnd } from '@/shared/utils/currency';
import { useNavigation } from '@/context/NavigationContext';
import { useAuth } from '@/features/auth/hooks/useAuth';

const contractTypes = {
  SELF_SERVICE_CONVERSION: { type: 'SELF_SERVICE_SUBSCRIPTION', label: 'Platform-Based Modernization Agreement' },
  WE_CONVERT_FOR_YOU: { type: 'MANAGED_CONVERSION_SOW', label: 'Managed Conversion SOW' },
} as const;
type WizardServiceMode = keyof typeof contractTypes;
type RequiredCustomerField = 'companyName' | 'taxId' | 'representativeName' | 'representativeTitle' | 'contactEmail' | 'businessAddress';
const customerInputClass = 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus aria-[invalid=true]:border-rose-500';

const STEPS = [
  { id: 1, title: 'Select Customer', subtitle: 'Customer & Organization' },
  { id: 2, title: 'Contract Type', subtitle: 'Type & Service Model' },
  { id: 3, title: 'Configure Services', subtitle: 'Capacity & Quotas' },
  { id: 4, title: 'Commercial Terms', subtitle: 'Pricing & Milestone Billing' },
  { id: 5, title: 'Legal Clauses', subtitle: 'Clauses & Terms' },
  { id: 6, title: 'Approval & Signature', subtitle: 'Signatories & Approvals' },
  { id: 7, title: 'Generate Draft', subtitle: 'Review & Generate Draft' },
];

export const CreateContractWizardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);
  const { setCustomBreadcrumbs } = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramOrgId = searchParams.get('orgId') || '';
  const paramLeadId = searchParams.get('leadId') || '';
  const paramQuoteId = searchParams.get('quoteId') || '';
  const paramCompany = searchParams.get('company') || '';
  const paramEmail = searchParams.get('email') || '';

  const draftKey = useMemo(
    () => `alsm_contract_wizard_draft_${paramLeadId || paramOrgId || paramQuoteId || 'default'}`,
    [paramLeadId, paramOrgId, paramQuoteId],
  );

  const restoredDraft = useMemo(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [draftKey]);

  const hasRestoredDraftRef = useRef<boolean>(Boolean(restoredDraft));
  const submittingRef = useRef<boolean>(false);
  const draftRequestIdRef = useRef<string>(restoredDraft?.draftRequestId || crypto.randomUUID());

  const initialStep = useMemo(() => {
    const urlStep = Number(searchParams.get('step'));
    if (Number.isInteger(urlStep) && urlStep >= 1 && urlStep <= 7) return urlStep;
    const savedStep = Number(restoredDraft?.currentStep);
    if (Number.isInteger(savedStep) && savedStep >= 1 && savedStep <= 7) return savedStep;
    return 1;
  }, [restoredDraft, searchParams]);

  const [currentStep, setCurrentStep] = useState<number>(initialStep);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Available data from backend
  const [orgList, setOrgList] = useState<any[]>([]);
  const [leadList, setLeadList] = useState<any[]>([]);
  const [, setTemplateList] = useState<any[]>([]);
  const [clauseLibrary, setClauseLibrary] = useState<ContractClause[]>([]);

  // Helper to detect if a name string resembles a raw username / email handle
  const isUsernameLike = (val?: string) => {
    if (!val) return false;
    const trimmed = val.trim();
    if (trimmed.includes(' ')) return false;
    return /^[a-z0-9_.-]{3,25}$/i.test(trimmed) && (/\d{2,}/.test(trimmed) || trimmed.length <= 12);
  };

  // Step 1: Customer Form
  const [selectedOrgId, setSelectedOrgId] = useState<string>(restoredDraft?.selectedOrgId ?? '');
  const [showCustomerErrors, setShowCustomerErrors] = useState(false);
  const [resolvingOrganization, setResolvingOrganization] = useState(true);
  const [selectedLeadId, setSelectedLeadId] = useState<string>(restoredDraft?.selectedLeadId ?? paramLeadId);
  const [customer, setCustomer] = useState<CustomerDetails>(
    restoredDraft?.customer ?? {
      companyName: paramCompany || '',
      taxId: '',
      businessAddress: '',
      representativeName: '',
      representativeTitle: '',
      contactEmail: paramEmail || '',
      contactPhone: '',
      contactPerson: '',
      powerOfAttorneyRef: '',
    },
  );

  // Step 2: Contract Type & Service Model
  const [title, setTitle] = useState<string>(
    restoredDraft?.title ?? 'Enterprise Modernization Master Services Agreement',
  );
  const [serviceMode, setServiceMode] = useState<WizardServiceMode>(
    restoredDraft?.serviceMode ?? 'WE_CONVERT_FOR_YOU',
  );
  const contractType = contractTypes[serviceMode];
  const [planTier, setPlanTier] = useState<string>(restoredDraft?.planTier ?? 'Enterprise Core Modernization');
  const [effectiveDate, setEffectiveDate] = useState<string>(
    restoredDraft?.effectiveDate ?? new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState<string>(
    restoredDraft?.endDate ?? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );

  // Step 3: Scope & Quotas
  const [scope, setScope] = useState<ServiceScope>(
    restoredDraft?.scope ?? {
      screensQuota: 500,
      programsQuota: 200,
      storageGb: 50,
      targetTechnology: 'React 19 + TypeScript + Spring Boot 3 Java',
      sourceCodeType: 'IBM 3270 BMS / AS400 DSPF & COBOL Logic',
      supportTier: 'Dedicated Enterprise SLA (2h response)',
      slaCommitment: '99.9% Platform Availability with Deterministic AST Validation',
      deliverables: [
        'Synthesized React 19 UI component repository with Tailwind styles',
        'Spring Boot 3 Java DTO contracts and JPA entities',
        'AST semantic equivalence & rule verification dossier',
        'Deployment architecture blueprint and migration runbook',
      ],
    },
  );

  const [quotaDrafts, setQuotaDrafts] = useState<{
    screensQuota: NumericDraft;
    programsQuota: NumericDraft;
    storageGb: NumericDraft;
  }>(
    restoredDraft?.quotaDrafts ?? {
      screensQuota: 500,
      programsQuota: 200,
      storageGb: 50,
    },
  );

  // Step 4: Commercial Terms
  const [subtotal, setSubtotal] = useState<NumericDraft>(restoredDraft?.subtotal ?? 500000000); // 500M VND default
  const [currency, setCurrency] = useState<string>(restoredDraft?.currency ?? 'VND');
  const [discountPercent, setDiscountPercent] = useState<NumericDraft>(restoredDraft?.discountPercent ?? 0);
  const [vatRate, setVatRate] = useState<NumericDraft>(restoredDraft?.vatRate ?? 10);
  const [paymentMethod, setPaymentMethod] = useState<string>(restoredDraft?.paymentMethod ?? 'Bank Wire Transfer');
  const paymentTermsDays = 'Per the agreed payment schedule';
  const [schedule, setSchedule] = useState(() => restoredDraft?.schedule ?? initialSchedule());
  const [showScheduleErrors, setShowScheduleErrors] = useState(false);
  const [bankAccountInfo] = useState<string>('');

  // Computed Commercials (safe when editing state is empty)
  const hasValidCommercials =
    typeof subtotal === 'number' &&
    Number.isFinite(subtotal) &&
    typeof discountPercent === 'number' &&
    Number.isFinite(discountPercent) &&
    typeof vatRate === 'number' &&
    Number.isFinite(vatRate);
  const discountAmount = hasValidCommercials ? Math.round((subtotal * discountPercent) / 100) : null;
  const afterDiscount = hasValidCommercials && discountAmount !== null ? subtotal - discountAmount : null;
  const vatAmount = hasValidCommercials && afterDiscount !== null ? Math.round((afterDiscount * vatRate) / 100) : null;
  const finalTotal = hasValidCommercials && afterDiscount !== null && vatAmount !== null ? afterDiscount + vatAmount : null;

  // Step 5: Clauses & Milestones
  const [selectedClauses, setSelectedClauses] = useState<ContractClause[]>(restoredDraft?.selectedClauses ?? []);
  const [milestones, setMilestones] = useState<ContractMilestone[]>(restoredDraft?.milestones ?? []);

  // Step 6: Approval & Signature
  const [internalApprover, setInternalApprover] = useState<string>(
    restoredDraft?.internalApprover ?? 'Commercial Director',
  );
  const [providerSignatoryName, setProviderSignatoryName] = useState<string>(
    restoredDraft?.providerSignatoryName ?? 'Nguyen Gia Khanh',
  );
  const [signatureDeadline, setSignatureDeadline] = useState<string>(
    restoredDraft?.signatureDeadline ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );

  // Sync current step to URL query (?step=...) so browser reload preserves step
  useEffect(() => {
    const stepStr = String(currentStep);
    if (searchParams.get('step') !== stepStr) {
      const next = new URLSearchParams(searchParams);
      next.set('step', stepStr);
      setSearchParams(next, { replace: true });
    }
  }, [currentStep, searchParams, setSearchParams]);

  // Persist wizard draft in sessionStorage across page reloads (only after initial resolution completes)
  useEffect(() => {
    if (resolvingOrganization) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          draftRequestId: draftRequestIdRef.current,
          currentStep,
          selectedOrgId,
          selectedLeadId,
          customer,
          title,
          serviceMode,
          planTier,
          effectiveDate,
          endDate,
          scope,
          quotaDrafts,
          subtotal,
          currency,
          discountPercent,
          vatRate,
          paymentMethod,
          schedule,
          selectedClauses,
          milestones,
          internalApprover,
          providerSignatoryName,
          signatureDeadline,
        }),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    resolvingOrganization,
    draftKey,
    currentStep,
    selectedOrgId,
    selectedLeadId,
    customer,
    title,
    serviceMode,
    planTier,
    effectiveDate,
    endDate,
    scope,
    quotaDrafts,
    subtotal,
    currency,
    discountPercent,
    vatRate,
    paymentMethod,
    schedule,
    selectedClauses,
    milestones,
    internalApprover,
    providerSignatoryName,
    signatureDeadline,
  ]);

  // Synchronize global header breadcrumb with origin
  useEffect(() => {
    if (paramLeadId) {
      const leadLabel = customer.companyName || paramCompany || 'Lead Detail';
      setCustomBreadcrumbs([
        { label: 'Leads (CRM)', path: '/sales/leads' },
        { label: leadLabel, path: `/sales/leads/${paramLeadId}` },
        { label: 'New Contract Wizard' },
      ]);
    } else if (paramOrgId) {
      setCustomBreadcrumbs([
        { label: 'Organizations', path: '/admin/billing/usage' },
        { label: paramCompany || customer.companyName || 'Organization', path: `/admin/billing/usage/${paramOrgId}` },
        { label: 'New Contract Wizard' },
      ]);
    } else {
      setCustomBreadcrumbs([
        { label: 'Quotes & Contracts', path: '/sales/contracts' },
        { label: 'New Contract Wizard' },
      ]);
    }

    return () => setCustomBreadcrumbs(null);
  }, [paramLeadId, paramOrgId, customer.companyName, paramCompany, setCustomBreadcrumbs]);

  // Initialize data and handle prefilling
  useEffect(() => {
    setResolvingOrganization(true);
    (async () => {
      try {
        const [custRes, tmplRes] = await Promise.all([
          contractsApi.getSelectableCustomers({ leadId: paramLeadId, organizationId: paramOrgId }),
          contractsApi.getTemplatesAndClauses(),
        ]);
        setOrgList(custRes.organizations || []);
        setLeadList(custRes.leads || []);
        setTemplateList(tmplRes.templates || []);
        const normalizedClauses = (tmplRes.clauses || []).map((c: any) => ({
          ...c,
          title: c.titleEn || c.title,
          description: c.descriptionEn || c.description,
        }));
        setClauseLibrary(normalizedClauses);
        if (!hasRestoredDraftRef.current || !restoredDraft?.selectedClauses?.length) {
          setSelectedClauses(normalizedClauses);
        }

        try {
          const profile = await companyProfileApi.getActiveProfile();
          if (profile) {
            const activeSigner = profile.signatoryConfig?.signerName || profile.representativeName;
            if (activeSigner && (!hasRestoredDraftRef.current || !restoredDraft?.providerSignatoryName)) {
              setProviderSignatoryName(activeSigner);
            }
          }
        } catch {
          // ignore error and maintain default
        }

        const draftHasCustomerData = Boolean(
          restoredDraft?.selectedOrgId ||
          restoredDraft?.customer?.taxId?.trim() ||
          restoredDraft?.customer?.businessAddress?.trim() ||
          restoredDraft?.customer?.representativeName?.trim(),
        );

        if (hasRestoredDraftRef.current && draftHasCustomerData) {
          if (!restoredDraft?.milestones?.length) {
            setMilestones([
              {
                title: 'Milestone 1: Legacy Extraction & Architecture Blueprint',
                description: 'Complete analysis of legacy BMS maps, copybooks, and batch dependencies.',
                targetDate: effectiveDate,
                paymentPercentage: 30,
                deliverables: ['Legacy Architecture Assessment', 'Component inventory matrix', 'Target schema specifications'],
                status: 'PENDING',
              },
              {
                title: 'Milestone 2: Deterministic AST Conversion & Validation',
                description: 'Automated synthesis of React 19 UI components and Spring Boot 3 microservices.',
                targetDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
                paymentPercentage: 40,
                deliverables: ['Synthesized frontend bundles', 'Spring Boot backend microservices', 'AST compliance report'],
                status: 'PENDING',
              },
              {
                title: 'Milestone 3: Final Acceptance & Production Handover',
                description: 'User acceptance testing, gap remediation, and certified production deliverables handover.',
                targetDate: endDate,
                paymentPercentage: 30,
                deliverables: ['Production deployment bundle', 'Certified sign-off dossier', '30-day warranty coverage'],
                status: 'PENDING',
              },
            ]);
          }
          return;
        }

        // Prefill from paramLeadId if present
        if (paramLeadId) {
          let matchedLead = custRes.leads?.find((l) => l.id === paramLeadId || l._id === paramLeadId);
          let leadDetail: any = null;
          try {
            leadDetail = await crmApi.getLeadById(paramLeadId);
          } catch {
            // fallback to custRes.leads
          }

          const targetLead = leadDetail || matchedLead;
          if (targetLead) {
            const targetId = targetLead.id || targetLead._id;
            setSelectedLeadId(targetId);
            if (!custRes.leads?.some((l) => (l.id || l._id) === targetId)) {
              setLeadList((prev) => [targetLead, ...prev]);
            }
            const recommendedOrg = custRes.organizations?.find(
              (o: any) => o.id === custRes.recommendedOrganizationId || o._id === custRes.recommendedOrganizationId,
            );
            const useOrgLegal = Boolean(recommendedOrg?.hasSavedLegalProfile);
            const comp = (useOrgLegal && recommendedOrg?.legalCompanyName) || targetLead.company || targetLead.companyName || (targetLead.title && !/^[a-f\d]{24}$/i.test(targetLead.title) ? targetLead.title : '') || targetLead.contactName || recommendedOrg?.legalCompanyName || recommendedOrg?.name || paramCompany || 'Enterprise Customer';
            setTitle(`Enterprise Modernization Agreement - ${comp}`);

            const rawContact = (targetLead.contactName || '').trim();
            const isUser = isUsernameLike(rawContact);
            const resolvedRepName = targetLead.representativeName?.trim()
              ? targetLead.representativeName.trim()
              : (!isUser ? rawContact : '');

            setCustomer({
              companyName: comp,
              taxId: (useOrgLegal && recommendedOrg?.taxId) || targetLead.taxId || recommendedOrg?.taxId || '',
              businessAddress: (useOrgLegal && recommendedOrg?.businessAddress) || targetLead.businessAddress || targetLead.address || recommendedOrg?.businessAddress || '',
              representativeName: (useOrgLegal && recommendedOrg?.representativeName) || resolvedRepName || recommendedOrg?.representativeName || '',
              representativeTitle: (useOrgLegal && recommendedOrg?.representativeTitle) || targetLead.representativeTitle || targetLead.contactTitle || recommendedOrg?.representativeTitle || '',
              contactEmail: (useOrgLegal && recommendedOrg?.contactEmail) || targetLead.signatoryEmail || targetLead.email || targetLead.contactEmail || recommendedOrg?.contactEmail || paramEmail,
              contactPhone: (useOrgLegal && recommendedOrg?.contactPhone) || targetLead.phone || recommendedOrg?.contactPhone || '',
              contactPerson: rawContact,
              powerOfAttorneyRef: 'POA-2026-ALSM-01',
            });

            setSelectedOrgId(custRes.recommendedOrganizationId ?? '');

            if (targetLead.estimatedScreens || targetLead.estimatedPrograms) {
              setScope((prev) => ({
                ...prev,
                screensQuota: targetLead.estimatedScreens || prev.screensQuota,
                programsQuota: targetLead.estimatedPrograms || prev.programsQuota,
              }));
              setQuotaDrafts((prev) => ({
                ...prev,
                screensQuota: targetLead.estimatedScreens || prev.screensQuota,
                programsQuota: targetLead.estimatedPrograms || prev.programsQuota,
              }));
            }

            if (paramQuoteId && targetLead.quotes) {
              const matchedQuote = targetLead.quotes.find((q: any) => q.id === paramQuoteId);
              if (matchedQuote) {
                setPlanTier(matchedQuote.plan || 'Enterprise Core Modernization');
                setSubtotal(matchedQuote.basePrice || matchedQuote.finalPrice || targetLead.dealValue || 500000000);
                setDiscountPercent(matchedQuote.discountPercent || 0);
              }
            } else if (targetLead.dealValue || targetLead.estimatedValue) {
              setSubtotal(targetLead.dealValue || targetLead.estimatedValue);
            }
          }
        } else if (paramOrgId) {
          const matchedOrg = custRes.organizations?.find((o: any) => o.id === paramOrgId || o._id === paramOrgId);
          setSelectedOrgId(matchedOrg?.id ?? '');
          const comp = matchedOrg?.legalCompanyName || matchedOrg?.name || matchedOrg?.companyName || paramCompany || 'Enterprise Organization';
          setTitle(`Enterprise Modernization Agreement - ${comp}`);
          setCustomer({
            companyName: comp,
            taxId: matchedOrg?.taxId || '',
            businessAddress: matchedOrg?.businessAddress || '',
            representativeName: matchedOrg?.representativeName || '',
            representativeTitle: matchedOrg?.representativeTitle || '',
            contactEmail: matchedOrg?.contactEmail || paramEmail,
            contactPhone: matchedOrg?.contactPhone || '',
            powerOfAttorneyRef: 'POA-2026-ALSM-01',
          });
        } else if (custRes.organizations && custRes.organizations.length > 0 && !paramCompany) {
          const first = custRes.organizations[0];
          setSelectedOrgId(first.id);
          setCustomer({
            companyName: first.legalCompanyName || first.name,
            taxId: first.taxId || '',
            businessAddress: first.businessAddress || '',
            representativeName: first.representativeName || '',
            representativeTitle: first.representativeTitle || '',
            contactEmail: first.contactEmail || '',
            contactPhone: first.contactPhone || '',
            powerOfAttorneyRef: 'POA-2026-ALSM-01',
          });
        }

        // Initialize default milestones
        setMilestones([
          {
            title: 'Milestone 1: Legacy Extraction & Architecture Blueprint',
            description: 'Complete analysis of legacy BMS maps, copybooks, and batch dependencies.',
            targetDate: effectiveDate,
            paymentPercentage: 30,
            deliverables: ['Legacy Architecture Assessment', 'Component inventory matrix', 'Target schema specifications'],
            status: 'PENDING',
          },
          {
            title: 'Milestone 2: Deterministic AST Conversion & Validation',
            description: 'Automated synthesis of React 19 UI components and Spring Boot 3 microservices.',
            targetDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
            paymentPercentage: 40,
            deliverables: ['Synthesized frontend bundles', 'Spring Boot backend microservices', 'AST compliance report'],
            status: 'PENDING',
          },
          {
            title: 'Milestone 3: Final Acceptance & Production Handover',
            description: 'User acceptance testing, gap remediation, and certified production deliverables handover.',
            targetDate: endDate,
            paymentPercentage: 30,
            deliverables: ['Production deployment bundle', 'Certified sign-off dossier', '30-day warranty coverage'],
            status: 'PENDING',
          },
        ]);
      } catch (err) {
        console.error('Failed to load initial wizard data:', err);
      } finally {
        setResolvingOrganization(false);
      }
    })();
  }, [paramLeadId, paramOrgId, paramQuoteId, paramCompany, paramEmail]);

  // Adjust deliverables dynamically when Service Mode changes
  const handleServiceModeChange = (mode: WizardServiceMode) => {
    setServiceMode(mode);
    if (mode === 'SELF_SERVICE_CONVERSION') {
      setScope((prev) => ({
        ...prev,
        supportTier: 'Standard Developer SLA (8x5 response)',
        slaCommitment: '99.5% Cloud AST Conversion API Availability',
        deliverables: [
          'Access to ALSM Cloud Web 2 modernization compiler workspace',
          'Platform-based automated AST translation CLI & Web SDK tokens',
          'Standard React 19 and Java Spring Boot target code templates',
          'Online documentation and knowledgebase access',
        ],
      }));
    } else {
      setScope((prev) => ({
        ...prev,
        supportTier: 'Dedicated Enterprise SLA (2h response)',
        slaCommitment: '99.9% Uptime with Deterministic AST Validation',
        deliverables: [
          'Full-service modernization execution performed by ALSM engineering team on Web 2',
          'Synthesized React 19 UI component repository with Tailwind styles',
          'Spring Boot 3 Java DTO contracts and JPA entities',
          'AST semantic equivalence & rule verification dossier delivered to Web 3',
          'Deployment architecture blueprint and migration runbook',
        ],
      }));
    }
  };

  const handleSelectExistingOrg = (orgId: string) => {
    setSelectedOrgId(orgId);
    if (!orgId) {
      return;
    }
    const found = orgList.find((o) => o.id === orgId);
    if (found) {
      setCustomer((prev) => {
        if (found.hasSavedLegalProfile) {
          return {
            ...prev,
            companyName: found.legalCompanyName || found.name || prev.companyName,
            taxId: found.taxId || prev.taxId,
            businessAddress: found.businessAddress || prev.businessAddress,
            representativeName: found.representativeName || prev.representativeName,
            representativeTitle: found.representativeTitle || prev.representativeTitle,
            contactEmail: found.contactEmail || prev.contactEmail,
            contactPhone: found.contactPhone || prev.contactPhone,
          };
        }
        if (selectedLeadId) {
          return {
            ...prev,
            companyName: prev.companyName || found.name,
            taxId: prev.taxId || found.taxId,
            businessAddress: prev.businessAddress || found.businessAddress,
            representativeName: prev.representativeName || found.representativeName,
            representativeTitle: prev.representativeTitle || found.representativeTitle,
            contactEmail: prev.contactEmail || found.contactEmail,
          };
        }
        return {
          ...prev,
          companyName: found.name,
          taxId: found.taxId || prev.taxId,
          businessAddress: found.businessAddress || prev.businessAddress,
          representativeName: found.representativeName || prev.representativeName,
          representativeTitle: found.representativeTitle || prev.representativeTitle,
          contactEmail: found.contactEmail || prev.contactEmail,
        };
      });
    }
  };

  const handleSelectLead = async (leadId: string) => {
    setSelectedLeadId(leadId);
    setSelectedOrgId('');
    const found = leadList.find((l) => l.id === leadId || l._id === leadId);
    if (found) {
      const comp = found.company || found.companyName || 'Enterprise Customer';
      setTitle(`Enterprise Modernization Agreement - ${comp}`);

      const rawContact = (found.contactName || '').trim();
      const isUser = isUsernameLike(rawContact);
      const resolvedRepName = found.representativeName?.trim()
        ? found.representativeName.trim()
        : (!isUser ? rawContact : '');

      setCustomer((prev) => ({
        ...prev,
        companyName: comp,
        taxId: found.taxId || prev.taxId,
        businessAddress: found.address || prev.businessAddress,
        representativeName: resolvedRepName || prev.representativeName,
        representativeTitle: found.representativeTitle || found.contactTitle || prev.representativeTitle,
        contactEmail: found.signatoryEmail || found.email || found.contactEmail || prev.contactEmail,
        contactPhone: found.phone || prev.contactPhone,
        contactPerson: rawContact || prev.contactPerson,
      }));
      if (found.estimatedValue) {
        setSubtotal(found.estimatedValue);
      }

      setResolvingOrganization(true);
      try {
        const result = await contractsApi.getSelectableCustomers({ leadId });
        setOrgList(result.organizations);
        setSelectedOrgId(result.recommendedOrganizationId ?? '');
        const recommendedOrg = result.organizations?.find(
          (o: any) => o.id === result.recommendedOrganizationId || o._id === result.recommendedOrganizationId,
        );
        if (recommendedOrg) {
          const useOrgLegal = Boolean(recommendedOrg.hasSavedLegalProfile);
          setCustomer((prev) => ({
            ...prev,
            companyName: (useOrgLegal && recommendedOrg.legalCompanyName) || prev.companyName,
            taxId: (useOrgLegal && recommendedOrg.taxId) || prev.taxId || recommendedOrg.taxId || '',
            businessAddress: (useOrgLegal && recommendedOrg.businessAddress) || prev.businessAddress || recommendedOrg.businessAddress || '',
            representativeName: (useOrgLegal && recommendedOrg.representativeName) || prev.representativeName || recommendedOrg.representativeName || '',
            representativeTitle: (useOrgLegal && recommendedOrg.representativeTitle) || prev.representativeTitle || recommendedOrg.representativeTitle || '',
            contactEmail: (useOrgLegal && recommendedOrg.contactEmail) || prev.contactEmail || recommendedOrg.contactEmail || '',
            contactPhone: (useOrgLegal && recommendedOrg.contactPhone) || prev.contactPhone || recommendedOrg.contactPhone || '',
          }));
        }
      } catch {
        setErrorMsg('Could not load the linked organization. Select an existing organization.');
      } finally {
        setResolvingOrganization(false);
      }
    }
  };

  const customerErrors = {
    companyName: customer.companyName.trim() ? undefined : 'Enter the customer legal name.',
    taxId: /^[0-9A-Z-]{8,20}$/i.test(customer.taxId.trim()) ? undefined : 'Enter a valid enterprise tax code.',
    representativeName: customer.representativeName.trim().length >= 3 && !isUsernameLike(customer.representativeName)
      ? undefined : 'Enter the full legal representative name.',
    representativeTitle: customer.representativeTitle.trim() ? undefined : 'Enter the representative position.',
    contactEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.contactEmail.trim()) ? undefined : 'Enter a valid signatory email.',
    businessAddress: customer.businessAddress.trim().length >= 5 ? undefined : 'Enter the registered business address.',
    organizationId: (
      orgList.some(org => org.id === selectedOrgId) ||
      (resolvingOrganization && /^[a-f\d]{24}$/i.test(selectedOrgId))
    ) ? undefined : 'Select an existing organization.',
  };

  const customerFieldError = (field: RequiredCustomerField | 'organizationId') => showCustomerErrors && customerErrors[field]
    ? <p id={`customer-${field}-error`} className="mt-1 text-xs text-rose-700">{customerErrors[field]}</p>
    : null;

  const customerValidationProps = (field: RequiredCustomerField | 'organizationId') => ({
    id: `customer-${field}`,
    required: true,
    'aria-invalid': Boolean(showCustomerErrors && customerErrors[field]),
    'aria-describedby': showCustomerErrors && customerErrors[field] ? `customer-${field}-error` : undefined,
  });

  const selectedOrg = orgList.find((o) => o.id === selectedOrgId);
  const hasLockedLegalProfile = Boolean(selectedOrg?.hasSavedLegalProfile);

  // Locked fields must always mirror the organization's saved legal profile, even when a stale browser
  // draft (or an earlier lead) left different values behind.
  useEffect(() => {
    if (resolvingOrganization || !selectedOrg?.hasSavedLegalProfile) return;
    setCustomer((prev) => {
      const next = {
        ...prev,
        companyName: selectedOrg.legalCompanyName || selectedOrg.name || prev.companyName,
        taxId: selectedOrg.taxId || prev.taxId,
        businessAddress: selectedOrg.businessAddress || prev.businessAddress,
        representativeName: selectedOrg.representativeName || prev.representativeName,
        representativeTitle: selectedOrg.representativeTitle || prev.representativeTitle,
        contactEmail: selectedOrg.contactEmail || prev.contactEmail,
        contactPhone: selectedOrg.contactPhone || prev.contactPhone,
      };
      const changed = (Object.keys(next) as Array<keyof typeof next>).some((key) => next[key] !== prev[key]);
      return changed ? next : prev;
    });
  }, [resolvingOrganization, selectedOrg]);
  const isCustomerFieldLocked = (field: RequiredCustomerField | 'contactPhone') => {
    if (!hasLockedLegalProfile) return false;
    if (field === 'contactPhone') return Boolean(selectedOrg?.contactPhone);
    return true;
  };
  const lockedCustomerInputClass = 'w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 cursor-not-allowed focus:outline-none';

  const customerInput = (field: RequiredCustomerField) => {
    const locked = isCustomerFieldLocked(field);
    return {
      ...customerValidationProps(field),
      value: customer[field],
      readOnly: locked,
      'aria-readonly': locked || undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        if (locked) return;
        const value = event.currentTarget.value;
        setCustomer(previous => ({ ...previous, [field]: value }));
      },
    };
  };

  const validateCustomer = () => {
    if (Object.values(customerErrors).some(Boolean)) {
      setShowCustomerErrors(true);
      setCurrentStep(1);
      setErrorMsg('Complete the required customer information.');
      return false;
    }
    setShowCustomerErrors(false);
    setErrorMsg(null);
    return true;
  };

  const validateQuotasAndCommercials = (): {
    screensQuota: number;
    programsQuota: number;
    storageGb: number;
    subtotalVal: number;
    discountVal: number;
    vatVal: number;
  } | null => {
    const quotaChecks = [
      validateNumericDraft(quotaDrafts.screensQuota, { required: true, integer: true, min: 1, label: 'Screen Conversion Quota' }),
      validateNumericDraft(quotaDrafts.programsQuota, { required: true, integer: true, min: 1, label: 'Programs Limit' }),
      validateNumericDraft(quotaDrafts.storageGb, { required: true, integer: true, min: 1, label: 'Storage Limit (GB)' }),
    ].filter(Boolean);

    if (quotaChecks.length > 0) {
      setCurrentStep(3);
      setErrorMsg(quotaChecks[0] as string);
      return null;
    }

    const commercialChecks = [
      validateNumericDraft(subtotal, { required: true, min: 0, label: 'Contract Value (Subtotal)' }),
      validateNumericDraft(discountPercent, { required: true, min: 0, max: 100, label: 'Discount Rate (%)' }),
      validateNumericDraft(vatRate, { required: true, min: 0, max: 100, label: 'VAT Tax Rate (%)' }),
    ].filter(Boolean);

    if (commercialChecks.length > 0) {
      setCurrentStep(4);
      setErrorMsg(commercialChecks[0] as string);
      return null;
    }

    const screensQuota = commitNumericDraft(quotaDrafts.screensQuota);
    const programsQuota = commitNumericDraft(quotaDrafts.programsQuota);
    const storageGb = commitNumericDraft(quotaDrafts.storageGb);
    const subtotalVal = commitNumericDraft(subtotal);
    const discountVal = commitNumericDraft(discountPercent);
    const vatVal = commitNumericDraft(vatRate);

    if (
      screensQuota === undefined ||
      programsQuota === undefined ||
      storageGb === undefined ||
      subtotalVal === undefined ||
      discountVal === undefined ||
      vatVal === undefined
    ) {
      setErrorMsg('Please enter valid numeric values for quotas and commercial terms.');
      return null;
    }

    return { screensQuota, programsQuota, storageGb, subtotalVal, discountVal, vatVal };
  };

  const validateBillingTerms = (subtotalVal: number, discountVal: number, vatVal: number) => {
    try {
      if (currency !== 'VND') throw new Error('Payment schedules use VND.');
      const terms = schedulePayload(schedule, commercialTotal(subtotalVal, discountVal, vatVal), { effectiveDate, endDate });
      setShowScheduleErrors(false);
      setErrorMsg(null);
      return terms;
    } catch (error) {
      setShowScheduleErrors(true);
      setCurrentStep(4);
      setErrorMsg(error instanceof Error ? error.message : 'Check the payment schedule.');
      return null;
    }
  };

  const handleCreateDraft = async (submitForReviewDirectly: boolean = false) => {
    if (submittingRef.current) return;
    if (!validateCustomer()) return;
    const validatedNumbers = validateQuotasAndCommercials();
    if (!validatedNumbers) return;
    const billingTerms = validateBillingTerms(
      validatedNumbers.subtotalVal,
      validatedNumbers.discountVal,
      validatedNumbers.vatVal,
    );
    if (!billingTerms) return;
    submittingRef.current = true;
    try {
      setSubmitting(true);
      setErrorMsg(null);

      const sanitizedCustomer: CustomerDetails = {
        companyName: customer.companyName.trim(),
        taxId: customer.taxId.trim(),
        businessAddress: customer.businessAddress.trim(),
        representativeName: customer.representativeName.trim(),
        representativeTitle: customer.representativeTitle.trim(),
        contactEmail: customer.contactEmail.trim(),
        contactPhone: customer.contactPhone?.trim() || '+84 24 3982 7710',
        powerOfAttorneyRef: customer.powerOfAttorneyRef?.trim() || 'POA-2026-ALSM-01',
      };

      const created = await contractsApi.createContract({
        title,
        serviceMode,
        contractType: contractType.type,
        organizationId: selectedOrgId,
        leadId: selectedLeadId || undefined,
        planTier,
        effectiveDate,
        endDate,
        customer: sanitizedCustomer,
        scope: {
          ...scope,
          screensQuota: validatedNumbers.screensQuota,
          programsQuota: validatedNumbers.programsQuota,
          storageGb: validatedNumbers.storageGb,
        },
        commercialTerms: {
          totalValue: validatedNumbers.subtotalVal,
          currency,
          discountPercent: validatedNumbers.discountVal,
          vatRate: validatedNumbers.vatVal,
          paymentStructure: schedule.mode === 'MILESTONE' ? 'MILESTONE_BASED' : schedule.mode,
          bankAccountInfo,
          paymentTermsDays,
        },
        clauses: selectedClauses,
        milestones,
        billingTerms,
        requestId: draftRequestIdRef.current,
      } as any);

      if (submitForReviewDirectly) {
        await contractsApi.submitForReview(created.id);
      }

      sessionStorage.removeItem(draftKey);
      navigate(`/sales/contracts/${created.id}`);
    } catch (err: any) {
      console.error('Failed to create contract draft:', err);
      const resData = err?.response?.data;
      if (resData?.code === 'CONTRACT_ORGANIZATION_NOT_FOUND' ||
          resData?.message === 'A scheduled contract requires an existing organization.') {
        setOrgList(previous => previous.filter(org => org.id !== selectedOrgId));
        setSelectedOrgId('');
        setShowCustomerErrors(true);
        setCurrentStep(1);
        setErrorMsg('The selected organization is unavailable. Select an existing organization.');
        return;
      }
      let serverMsg = '';
      if (Array.isArray(resData?.details) && resData.details.length > 0) {
        serverMsg = resData.details.join('; ');
      } else if (typeof resData?.message === 'string' && resData.message !== 'Request validation failed') {
        serverMsg = resData.message;
      } else if (Array.isArray(resData?.message)) {
        serverMsg = resData.message.join('; ');
      } else if (resData?.message) {
        serverMsg = resData.message;
      } else if (err.message) {
        serverMsg = err.message;
      } else {
        serverMsg = 'Failed to create contract draft';
      }
      setErrorMsg(serverMsg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-6 min-w-0">
      {/* ── 7-Step Progress Stepper ───────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-[#DCE3EC] p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 mb-3.5 border-b border-slate-100">
          <div>
            <h1 className="text-xl font-bold text-[#17263A] tracking-tight">
              New Contract Creation Wizard
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                sessionStorage.removeItem(draftKey);
                if (paramLeadId) {
                  navigate(`/sales/leads/${paramLeadId}?tab=contracts`);
                } else {
                  navigate('/sales/contracts');
                }
              }}
              className="text-xs"
            >
              Cancel
            </Button>
            <span className="text-xs font-semibold text-[#244A70] bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
              Step {currentStep} of {STEPS.length}: {STEPS[currentStep - 1]?.title}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {STEPS.map((s) => {
            const isCompleted = currentStep > s.id;
            const isCurrent = currentStep === s.id;
            return (
              <div
                key={s.id}
                onClick={() => isCompleted && setCurrentStep(s.id)}
                className={`flex items-start gap-2 px-2 py-2 border-b-2 transition-all ${
                  isCurrent
                    ? 'border-brand-accent bg-brand-surface/40'
                    : isCompleted
                    ? 'cursor-pointer border-emerald-500/60 hover:bg-slate-50'
                    : 'border-transparent'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                      ? 'bg-[#244A70] text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : s.id}
                </div>
                <div className="min-w-0">
                  <div className={`text-xs font-bold truncate ${isCurrent ? 'text-link' : isCompleted ? 'text-slate-800' : 'text-slate-700'}`}>
                    {s.title}
                  </div>
                  <div className="text-xs text-slate-600 truncate">{s.subtitle}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Error alert banner */}
      {errorMsg && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-500 font-bold cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* ── STEP 1: SELECT CUSTOMER & ORGANIZATION ───────────────────────────── */}
      {currentStep === 1 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#244A70]" />
                Step 1: Select Enterprise Customer &amp; Legal Entity
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-prose leading-relaxed">
                Choose an existing Organization or active CRM Lead to prefill corporate identity, tax number, and signatory data.
              </p>
            </div>
            {/* Informative Guidance Banner for Sales */}
            {selectedLeadId ? (
              <div className="border-l-2 border-[#244A70] bg-blue-50/50 pl-4 pr-3 py-2.5 text-blue-900 flex items-start gap-3">
                <FileCheck className="w-5 h-5 text-[#244A70] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-[#244A70] flex items-center gap-2 flex-wrap">
                    <span>New Enterprise Contract from CRM Lead</span>
                    <span className="px-2 py-0.5 bg-blue-100 text-[#244A70] text-xs font-semibold rounded-full">
                      CRM Sales Link
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed text-xs max-w-prose">
                    Customer legal entity details have been synchronized from CRM Lead. The contract will be linked to the <strong>Organization Tenant</strong> below to manage ownership, service quotas, and Web 3 account provisioning upon execution.
                  </p>
                </div>
              </div>
            ) : null}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="customer-organizationId" className="block text-xs font-semibold text-slate-700">
                    Organization Tenant *
                  </label>
                  <span className="text-xs text-[#244A70] font-medium">Required Link</span>
                </div>
                <NativeSelect variant="default"
                  {...customerValidationProps('organizationId')}
                  value={selectedOrgId}
                  disabled={resolvingOrganization}
                  onChange={(e) => handleSelectExistingOrg(e.target.value)}
                  wrapperClassName="block w-full"
                  className={`${customerInputClass} text-xs`}
                >
                  <option value="">Select an organization</option>
                  {orgList.length > 0 && (
                    <optgroup label="Existing Organizations on ALSM (Renewal / Extension)">
                      {orgList.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} ({org.taxId || 'No Tax ID'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </NativeSelect>
                {customerFieldError('organizationId')}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Prefill from CRM Sales Lead
                  </label>
                  <span className="text-xs text-[#244A70] font-bold">New Customer (Recommended)</span>
                </div>
                <NativeSelect variant="default"
                  aria-label="Prefill from CRM Sales Lead"
                  value={selectedLeadId}
                  disabled={resolvingOrganization}
                  onChange={(e) => { void handleSelectLead(e.target.value); }}
                  wrapperClassName="block w-full"
                >
                  <option value="">-- Choose CRM Lead --</option>
                  {leadList.map((lead) => (
                    <option key={lead.id || lead._id} value={lead.id || lead._id}>
                      {lead.company || lead.companyName} ({lead.contactName})
                    </option>
                  ))}
                </NativeSelect>
                <span className="text-xs text-[#244A70] block mt-1 max-w-prose">
                  Synchronizing legal entity details from selected Lead.
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#17263A] uppercase tracking-wider">
                  Customer Legal Entity Information
                </h3>
                {hasLockedLegalProfile && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                    <Lock className="w-3 h-3 shrink-0" />
                    Locked from Customer Legal Profile
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label htmlFor="customer-companyName" className="block font-semibold text-slate-700 mb-1">
                    Customer Legal Name *
                  </label>
                  <input
                    type="text"
                    {...customerInput('companyName')}
                    placeholder="e.g. Fintech Nexus Ltd."
                    className={isCustomerFieldLocked('companyName') ? lockedCustomerInputClass : customerInputClass}
                  />
                  {customerFieldError('companyName')}
                </div>

                <div>
                  <label htmlFor="customer-taxId" className="block font-semibold text-slate-700 mb-1">
                    Enterprise Tax Code *
                  </label>
                  <input
                    type="text"
                    {...customerInput('taxId')}
                    placeholder="e.g. 0108849201"
                    className={isCustomerFieldLocked('taxId') ? lockedCustomerInputClass : customerInputClass}
                  />
                  {customerFieldError('taxId')}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="customer-representativeName" className="block font-semibold text-slate-700">
                      Legal Representative *
                    </label>
                    <span className="text-xs text-slate-600">Statutory Signatory</span>
                  </div>
                  <input
                    type="text"
                    {...customerInput('representativeName')}
                    placeholder="e.g. Nguyen Van Hoang (Full legal name)"
                    className={isCustomerFieldLocked('representativeName') ? lockedCustomerInputClass : customerInputClass}
                  />
                  {customerFieldError('representativeName')}
                </div>

                <div>
                  <label htmlFor="customer-representativeTitle" className="block font-semibold text-slate-700 mb-1">
                    Representative Position *
                  </label>
                  <input
                    type="text"
                    {...customerInput('representativeTitle')}
                    placeholder="e.g. Managing Director / CEO"
                    className={isCustomerFieldLocked('representativeTitle') ? lockedCustomerInputClass : customerInputClass}
                  />
                  {customerFieldError('representativeTitle')}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-700">
                      CRM Point of Contact
                    </label>
                    <span className="text-xs text-slate-600">Sales Reference</span>
                  </div>
                  <input
                    type="text"
                    value={customer.contactPerson || ''}
                    onChange={(e) => setCustomer({ ...customer, contactPerson: e.target.value })}
                    placeholder="e.g. Lead contact person"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                  />
                </div>

                <div>
                  <label htmlFor="customer-contactEmail" className="block font-semibold text-slate-700 mb-1">
                    Signatory Email *
                  </label>
                  <input
                    type="email"
                    {...customerInput('contactEmail')}
                    placeholder="e.g. signatory@company.com"
                    className={isCustomerFieldLocked('contactEmail') ? lockedCustomerInputClass : customerInputClass}
                  />
                  {customerFieldError('contactEmail')}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={customer.contactPhone || ''}
                    readOnly={isCustomerFieldLocked('contactPhone')}
                    aria-readonly={isCustomerFieldLocked('contactPhone') || undefined}
                    onChange={(e) => {
                      if (isCustomerFieldLocked('contactPhone')) return;
                      setCustomer({ ...customer, contactPhone: e.target.value });
                    }}
                    placeholder="e.g. +84 24 3982 7710"
                    className={isCustomerFieldLocked('contactPhone') ? lockedCustomerInputClass : 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus'}
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label htmlFor="customer-businessAddress" className="block font-semibold text-slate-700 mb-1">
                    Registered Business Address *
                  </label>
                  <input
                    type="text"
                    {...customerInput('businessAddress')}
                    placeholder="e.g. Keangnam Landmark 72, Pham Hung, Nam Tu Liem, Hanoi, Vietnam"
                    className={isCustomerFieldLocked('businessAddress') ? lockedCustomerInputClass : customerInputClass}
                  />
                  {customerFieldError('businessAddress')}
                </div>
              </div>
            </div>

            {/* Provider Legal Entity static details */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <span className="text-xs font-bold text-[#17263A] block">
                Provider Legal Entity (Countersigning Party)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-700">
                <div>
                  <span className="text-slate-600 block text-xs font-medium">Company Name</span>
                  <span className="font-bold">ALSM Technology Solutions JSC</span>
                </div>
                <div>
                  <span className="text-slate-600 block text-xs font-medium">Enterprise Tax ID</span>
                  <span className="font-mono">0109988776</span>
                </div>
                <div>
                  <span className="text-slate-600 block text-xs font-medium">Headquarters</span>
                  <span>Keangnam Landmark 72, Hanoi, Vietnam</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── STEP 2: CONTRACT TYPE & SERVICE MODEL ────────────────────────────── */}
      {currentStep === 2 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-[#244A70]" />
                Step 2: Choose Service Track &amp; Contract Category
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-prose leading-relaxed">
                Choose between Platform-Based Modernization or full turnkey Managed Modernization Services.
              </p>
            </div>

            {/* Service Model Selection Options */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                onClick={() => handleServiceModeChange('SELF_SERVICE_CONVERSION')}
                className={`p-4 rounded-lg border-l-4 cursor-pointer transition-all ${
                  serviceMode === 'SELF_SERVICE_CONVERSION'
                    ? 'border-l-[#244A70] bg-blue-50/50'
                    : 'border-l-slate-300 bg-[#F8FAFC] hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-[#17263A] flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-[#244A70]" />
                    Platform-Based Modernization
                  </span>
                  {serviceMode === 'SELF_SERVICE_CONVERSION' && (
                    <Badge variant="primary">Selected</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed max-w-prose">
                  Customer uploads source code directly, triggers automated compiler modernization, and manages React 19 / Spring Boot 3 deliverables.
                </p>
                <div className="mt-3 text-xs text-blue-700 font-semibold">
                  ✓ Automatically provision quotas &amp; API tokens via contract
                </div>
              </div>

              <div
                onClick={() => handleServiceModeChange('WE_CONVERT_FOR_YOU')}
                className={`p-4 rounded-lg border-l-4 cursor-pointer transition-all ${
                  serviceMode === 'WE_CONVERT_FOR_YOU'
                    ? 'border-l-[#244A70] bg-blue-50/50'
                    : 'border-l-slate-300 bg-[#F8FAFC] hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-[#17263A] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#244A70]" />
                    Managed Modernization Services
                  </span>
                  {serviceMode === 'WE_CONVERT_FOR_YOU' && (
                    <Badge variant="success">Selected</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed max-w-prose">
                  Customer provides source files and specs. ALSM engineers modernize code on Web 2; customer tracks milestones and receives deliverables on Web 3.
                </p>
                <div className="mt-3 text-xs text-emerald-700 font-semibold">
                  ✓ Includes 99.9% AST SLA guarantee and 30-day warranty
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Contract Agreement Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>

              <div>
                <label htmlFor="wizard-contract-type" className="block font-semibold text-slate-700 mb-1">
                  Contract Type
                </label>
                <NativeSelect variant="default"
                  id="wizard-contract-type"
                  value={serviceMode}
                  onChange={(event) => handleServiceModeChange(event.currentTarget.value as WizardServiceMode)}
                  wrapperClassName="block w-full"
                >
                  {Object.entries(contractTypes).map(([mode, option]) => <option key={mode} value={mode}>{option.label}</option>)}
                </NativeSelect>
              </div>

              <div>
                <label htmlFor="contract-effective-date" className="block font-semibold text-slate-700 mb-1">
                  Effective Start Date *
                </label>
                <input
                  id="contract-effective-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>

              <div>
                <label htmlFor="contract-end-date" className="block font-semibold text-slate-700 mb-1">
                  Expiration / Delivery End Date *
                </label>
                <input
                  id="contract-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Subscription Plan Tier
                </label>
                <NativeSelect variant="default"
                  value={planTier}
                  onChange={(e) => setPlanTier(e.target.value)}
                  wrapperClassName="block w-full"
                >
                  <option value="Starter">Starter Conversion Tier</option>
                  <option value="Professional">Professional Tier</option>
                  <option value="Enterprise Core Modernization">Enterprise Core Modernization</option>
                  <option value="Mission-Critical Banking Suite">Mission-Critical Banking Suite</option>
                </NativeSelect>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── STEP 3: CONFIGURE SERVICES & QUOTAS ──────────────────────────────── */}
      {currentStep === 3 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
                <div>
                  <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                    <Monitor className="w-5 h-5 text-[#244A70]" />
                    Step 3: Configure Services &amp; Screen Quotas
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 max-w-prose leading-relaxed">
                    Set resource limits allocated to this customer upon contract execution. Quotas are applied only when active.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <NumericInput
                      label="Screen Conversion Quota *"
                      value={quotaDrafts.screensQuota}
                      onValueChange={(val) => {
                        setQuotaDrafts((prev) => ({ ...prev, screensQuota: val }));
                        if (typeof val === 'number') setScope((prev) => ({ ...prev, screensQuota: val }));
                      }}
                      integer
                      min={1}
                      required
                      validateOnBlur
                      helperText="Screens to convert"
                      className="bg-slate-50 border-slate-200 rounded-lg font-bold text-slate-800"
                    />
                  </div>

                  <div>
                    <NumericInput
                      label="Programs Limit *"
                      value={quotaDrafts.programsQuota}
                      onValueChange={(val) => {
                        setQuotaDrafts((prev) => ({ ...prev, programsQuota: val }));
                        if (typeof val === 'number') setScope((prev) => ({ ...prev, programsQuota: val }));
                      }}
                      integer
                      min={1}
                      required
                      validateOnBlur
                      helperText="Backend logic programs"
                      className="bg-slate-50 border-slate-200 rounded-lg font-bold text-slate-800"
                    />
                  </div>

                  <div>
                    <NumericInput
                      label="Storage Limit (GB) *"
                      value={quotaDrafts.storageGb}
                      onValueChange={(val) => {
                        setQuotaDrafts((prev) => ({ ...prev, storageGb: val }));
                        if (typeof val === 'number') setScope((prev) => ({ ...prev, storageGb: val }));
                      }}
                      integer
                      min={1}
                      required
                      validateOnBlur
                      helperText="Artifacts & logs pool"
                      className="bg-slate-50 border-slate-200 rounded-lg font-bold text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Support Level SLA
                    </label>
                    <NativeSelect variant="default"
                      value={scope.supportTier}
                      onChange={(e) => setScope({ ...scope, supportTier: e.target.value })}
                      wrapperClassName="block w-full"
                    >
                      <option value="Standard Developer SLA (8x5 response)">Standard Developer SLA (8x5 response)</option>
                      <option value="Dedicated Enterprise SLA (2h response)">Dedicated Enterprise SLA (2h response)</option>
                      <option value="Mission-Critical 24/7 SLA (15m response)">Mission-Critical 24/7 SLA (15m response)</option>
                    </NativeSelect>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      AST Semantic Commitment
                    </label>
                    <input
                      type="text"
                      value={scope.slaCommitment}
                      onChange={(e) => setScope({ ...scope, slaCommitment: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700">
                    Included Contract Deliverables
                  </label>
                  {(scope.deliverables || []).map((del, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#244A70]" />
                      <input
                        type="text"
                        value={del}
                        onChange={(e) => {
                          const updated = [...(scope.deliverables || [])];
                          updated[idx] = e.target.value;
                          setScope({ ...scope, deliverables: updated });
                        }}
                        className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
                      />
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Scope Summary Panel */}
            <div className="space-y-4">
              <Card variant="default" padding="md" className="bg-slate-50 border-slate-200 space-y-3">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                  Quota Summary Panel
                </span>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200">
                    <span className="text-slate-600 shrink-0">Screen Quota:</span>
                    <span className="font-bold text-[#244A70]">{scope.screensQuota} screens</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200">
                    <span className="text-slate-600 shrink-0">Programs:</span>
                    <span className="font-bold text-slate-800">{scope.programsQuota}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200">
                    <span className="text-slate-600 shrink-0">Storage:</span>
                    <span className="font-bold text-slate-800">{scope.storageGb} GB</span>
                  </div>
                  <div className="flex items-start justify-between gap-3 pb-1 border-b border-slate-200">
                    <span className="text-slate-600 shrink-0">Plan:</span>
                    <span className="font-semibold text-slate-800 text-right break-words min-w-0">{planTier}</span>
                  </div>
                </div>
                <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-600 leading-relaxed max-w-prose flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Note: Quotas configured here will only be granted to the customer tenant once this contract reaches <span className="font-bold text-emerald-700">Active</span> status.</span>
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* ── STEP 4: COMMERCIAL TERMS ─────────────────────────────────────────── */}
      {currentStep === 4 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-600" />
                Step 4: Commercial Pricing & Payment Structure
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-prose leading-relaxed">
                Configure base contract valuation, volume discount, VAT rate, and milestone billing disbursements.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <NumericInput
                  label="Contract Value (Subtotal) *"
                  value={subtotal}
                  onValueChange={setSubtotal}
                  allowDecimal={false}
                  formatThousandsOnBlur
                  min={0}
                  required
                  validateOnBlur
                  className="bg-slate-50 border-slate-200 rounded-lg font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Currency
                </label>
                <NativeSelect variant="default"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  wrapperClassName="block w-full"
                >
                  <option value="VND">VND (Vietnam Dong)</option>
                  <option value="USD">USD (US Dollar)</option>
                </NativeSelect>
              </div>

              <div>
                <NumericInput
                  label="Discount Rate (%)"
                  value={discountPercent}
                  onValueChange={setDiscountPercent}
                  allowDecimal
                  min={0}
                  max={100}
                  required
                  validateOnBlur
                  className="bg-slate-50 border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>

              <div>
                <NumericInput
                  label="VAT Tax Rate (%)"
                  value={vatRate}
                  onValueChange={setVatRate}
                  allowDecimal
                  min={0}
                  max={100}
                  required
                  validateOnBlur
                  className="bg-slate-50 border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-2 border-t border-slate-100">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Payment Method
                </label>
                <NativeSelect variant="default"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  wrapperClassName="block w-full"
                >
                  <option value="Bank Wire Transfer">Bank Wire Transfer</option>
                  <option value="Escrow Account">Escrow Account</option>
                  <option value="Direct Debit">Corporate Direct Debit</option>
                </NativeSelect>
              </div>

            </div>

            <PaymentScheduleBuilder draft={schedule} onChange={next => { setSchedule(next); setErrorMsg(null); }}
              totalVnd={commercialTotal(typeof subtotal === 'number' ? subtotal : 0, typeof discountPercent === 'number' ? discountPercent : 0, typeof vatRate === 'number' ? vatRate : 0)} milestones={milestones} showErrors={showScheduleErrors}
              term={{ effectiveDate, endDate }} />

            {/* Live Calculation Panel */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <span className="text-xs font-bold text-[#17263A] block">
                Financial Calculation Breakdown
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-600 block text-xs font-medium">Subtotal</span>
                  <span className="font-semibold text-slate-800">{typeof subtotal === 'number' ? formatVnd(subtotal) : '—'}</span>
                </div>
                <div>
                  <span className="text-slate-600 block text-xs font-medium">Discount ({discountPercent === '' ? '—' : discountPercent}%)</span>
                  <span className="font-semibold text-rose-700">{discountAmount !== null ? `-${formatVnd(discountAmount)}` : '—'}</span>
                </div>
                <div>
                  <span className="text-slate-600 block text-xs font-medium">VAT ({vatRate === '' ? '—' : vatRate}%)</span>
                  <span className="font-semibold text-slate-800">{vatAmount !== null ? `+${formatVnd(vatAmount)}` : '—'}</span>
                </div>
                <div>
                  <span className="text-slate-600 block text-xs font-medium">Final Contract Value</span>
                  <span className="font-extrabold text-emerald-700 text-sm">{finalTotal !== null ? formatVnd(finalTotal) : '—'}</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── STEP 5: LEGAL CLAUSES ────────────────────────────────────────────── */}
      {currentStep === 5 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#244A70]" />
                Step 5: Approved Legal Clauses & Compliance Terms
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Select legally reviewed clauses for intellectual property protection, confidentiality, data security, and governing law.
              </p>
            </div>

            <div className="divide-y divide-[#DCE3EC] border-t border-b border-[#DCE3EC]">
              {clauseLibrary.map((clause, idx) => {
                const clauseTitle = clause.titleEn || clause.title;
                const clauseDesc = clause.descriptionEn || clause.description;
                const isSelected = selectedClauses.some((c) => (c.titleEn || c.title) === clauseTitle);
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      if (isSelected) {
                        setSelectedClauses(selectedClauses.filter((c) => (c.titleEn || c.title) !== clauseTitle));
                      } else {
                        setSelectedClauses([...selectedClauses, clause]);
                      }
                    }}
                    className={`py-4 px-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/40'
                        : 'bg-white hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => {
                            if (isSelected) {
                              setSelectedClauses(selectedClauses.filter((c) => (c.titleEn || c.title) !== clauseTitle));
                            } else {
                              setSelectedClauses([...selectedClauses, clause]);
                            }
                          }}
                          className="rounded text-[#244A70] focus:ring-focus w-4 h-4 shrink-0 cursor-pointer"
                        />
                        <span className="text-sm font-bold text-[#17263A]">{clauseTitle}</span>
                      </div>
                      <Badge variant="secondary">
                        {clause.category.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-sm text-slate-700 mt-2 leading-relaxed pl-6">
                      {clauseDesc}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* ── STEP 6: APPROVAL & SIGNATURE ─────────────────────────────────────── */}
      {currentStep === 6 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                <Lock className="w-5 h-5 text-[#244A70]" />
                Step 6: Approval Workflow & E-Signatures
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-prose leading-relaxed">
                Configure internal review approvers, customer signatory information, and countersignature routing.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Internal Commercial Approver *
                </label>
                <NativeSelect variant="default"
                  value={internalApprover}
                  onChange={(e) => setInternalApprover(e.target.value)}
                  wrapperClassName="block w-full"
                >
                  <option value="Commercial Director">Commercial Director (Alice Commercial)</option>
                  <option value="Managing Director">Managing Director (David Pham)</option>
                  <option value="General Legal Counsel">General Legal Counsel (Attorney Tran)</option>
                </NativeSelect>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Signature Execution Deadline *
                </label>
                <input
                  type="date"
                  value={signatureDeadline}
                  onChange={(e) => setSignatureDeadline(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ALSM Provider Signatory
                </label>
                <input
                  type="text"
                  value={providerSignatoryName}
                  onChange={(e) => setProviderSignatoryName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Customer Signatory Email
                </label>
                <input
                  type="email"
                  value={customer.contactEmail}
                  readOnly={hasLockedLegalProfile}
                  aria-readonly={hasLockedLegalProfile || undefined}
                  onChange={(e) => {
                    if (hasLockedLegalProfile) return;
                    setCustomer({ ...customer, contactEmail: e.target.value });
                  }}
                  className={
                    hasLockedLegalProfile
                      ? 'w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 cursor-not-allowed focus:outline-none'
                      : 'w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-focus'
                  }
                />
                {hasLockedLegalProfile && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Synced from verified Organization Legal Profile.
                  </p>
                )}
              </div>
            </div>

            {/* E-Signature Integration Status Banner */}
            <div className="border-l-2 border-emerald-600 bg-emerald-50/60 pl-4 pr-3 py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  ALSM Corporate Digital Signature &amp; Official Seal (e-Contract)
                </span>
                <span className="px-2 py-0.5 rounded font-mono text-xs font-bold bg-emerald-100 text-emerald-800">
                  VNPT-CA • Ready for Automated Signing
                </span>
              </div>
              <p className="text-xs text-emerald-900 leading-relaxed max-w-prose">
                The contract will be automatically stamped with corporate seal and ALSM digital signature ({providerSignatoryName || 'Nguyen Gia Khanh'} - General Director) from Company Profile upon initialization or customer execution.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* ── STEP 7: REVIEW & GENERATE DRAFT ─────────────────────────────────── */}
      {currentStep === 7 && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <Card variant="default" padding="lg" className="bg-white border-[#DCE3EC] space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#17263A] flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-emerald-700" />
                Step 7: Final Contract Review &amp; Draft Generation
              </h2>
              <p className="text-xs text-slate-600 mt-1 max-w-prose leading-relaxed">
                Verify all contract terms before generating the legal draft document. Contracts are created in Draft status and will require review before activation.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="border-l-2 border-[#244A70] pl-4 py-1 space-y-2">
                <span className="font-bold text-[#17263A] text-xs block">
                  Customer &amp; Agreement Track
                </span>
                <div className="space-y-1">
                  <div><span className="text-slate-600">Customer Legal Name:</span> <span className="font-bold">{customer.companyName}</span></div>
                  <div><span className="text-slate-600">Tax ID:</span> <span className="font-mono">{customer.taxId}</span></div>
                  <div><span className="text-slate-600">Contract Agreement:</span> <span className="font-bold">{title}</span></div>
                  <div><span className="text-slate-600">Contract Type:</span> <span className="font-semibold text-blue-700">{contractType.label}</span></div>
                </div>
              </div>

              <div className="border-l-2 border-emerald-600 pl-4 py-1 space-y-2">
                <span className="font-bold text-[#17263A] text-xs block">
                  Financial Terms
                </span>
                <div className="space-y-1">
                  <div><span className="text-slate-600">Final Contract Value:</span> <span className="font-bold text-emerald-700 text-sm">{formatVnd(finalTotal)}</span></div>
                  <div><span className="text-slate-600">Payment Terms:</span> <span>{schedule.mode.replace(/_/g, ' ')}</span></div>
                  <div><span className="text-slate-600">Effective Dates:</span> <span>{effectiveDate} to {endDate}</span></div>
                  <div><span className="text-slate-600">Selected Clauses:</span> <span>{selectedClauses.length} clauses attached</span></div>
                </div>
              </div>
            </div>

            <div className="border-l-2 border-emerald-600 bg-emerald-50/60 pl-4 pr-3 py-3 flex items-center text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="max-w-prose">Ready to create contract draft. Draft will be queued for commercial review and signatory approval.</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── Wizard Bottom Navigation Buttons ─────────────────────────────────── */}
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-[#DCE3EC] shadow-2xs">
        <Button
          variant="outline"
          onClick={() => setCurrentStep((s) => Math.max(1, s - 1))}
          disabled={currentStep === 1 || submitting}
          className="text-xs"
        >
          Previous Step
        </Button>

        <div className="flex items-center gap-2">
          {currentStep < 7 ? (
            <Button
              variant="primary"
              disabled={currentStep === 1 && resolvingOrganization}
              onClick={() => {
                if (currentStep === 1 && !validateCustomer()) return;
                if (currentStep === 3) {
                  const quotaErr = [
                    validateNumericDraft(quotaDrafts.screensQuota, { required: true, integer: true, min: 1, label: 'Screen Conversion Quota' }),
                    validateNumericDraft(quotaDrafts.programsQuota, { required: true, integer: true, min: 1, label: 'Programs Limit' }),
                    validateNumericDraft(quotaDrafts.storageGb, { required: true, integer: true, min: 1, label: 'Storage Limit (GB)' }),
                  ].find(Boolean);
                  if (quotaErr) {
                    setErrorMsg(quotaErr);
                    return;
                  }
                }
                if (currentStep === 4) {
                  const validatedNumbers = validateQuotasAndCommercials();
                  if (!validatedNumbers) return;
                  if (!validateBillingTerms(validatedNumbers.subtotalVal, validatedNumbers.discountVal, validatedNumbers.vatVal)) return;
                }
                setCurrentStep((s) => Math.min(7, s + 1));
              }}
              className="text-xs bg-primary hover:bg-primary-hover text-white inline-flex items-center gap-1.5"
            >
              Continue
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => handleCreateDraft(false)}
                disabled={submitting}
                className="text-xs"
              >
                {submitting ? 'Creating Draft...' : 'Save as Draft'}
              </Button>
              <Button
                variant="primary"
                onClick={() => handleCreateDraft(true)}
                disabled={submitting}
                className="text-xs px-4 py-2 bg-primary hover:bg-primary-hover text-white inline-flex items-center gap-2 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting
                  ? 'Submitting...'
                  : isPlatformAdmin
                    ? 'Create & Send to Customer'
                    : 'Submit for Commercial Approval'}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
