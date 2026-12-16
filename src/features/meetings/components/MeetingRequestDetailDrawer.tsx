import React, { useState } from 'react';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  FileCheck,
  FileText,
  Mail,
  Phone,
  Send,
  Shield,
  TrendingUp,
  User,
  UserCheck,
  Video,
  Check,
  Copy,
} from 'lucide-react';
import { Badge, Button, Card, Modal, formatBadgeLabel } from '@/shared/ui';
import type { MeetingRequest } from '../types/meeting-request';

interface MeetingRequestDetailDrawerProps {
  meeting: MeetingRequest | null;
  isOpen: boolean;
  onClose: () => void;
  onAssignSales: () => void;
  onProposeSlots: () => void;
  onConfirmMeeting: () => void;
  onReschedule: () => void;
  onCancel: () => void;
  onRecordOutcome: () => void;
  onConvertToOpportunity: () => void;
  onCreateQuote: () => void;
  onAddNote: (content: string) => Promise<void>;
}

export const MeetingRequestDetailDrawer: React.FC<MeetingRequestDetailDrawerProps> = ({
  meeting,
  isOpen,
  onClose,
  onAssignSales,
  onProposeSlots,
  onConfirmMeeting,
  onReschedule,
  onCancel,
  onRecordOutcome,
  onConvertToOpportunity,
  onCreateQuote,
  onAddNote,
}) => {
  const [activeTab, setActiveTab] = useState<'details' | 'scheduling' | 'pipeline' | 'notes'>('details');
  const [newNote, setNewNote] = useState('');
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!isOpen || !meeting) return null;

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    setIsSubmittingNote(true);
    try {
      await onAddNote(newNote.trim());
      setNewNote('');
    } finally {
      setIsSubmittingNote(false);
    }
  };

  const handleCopyMeetLink = () => {
    if (meeting?.scheduling?.meetingUrl) {
      navigator.clipboard.writeText(meeting.scheduling.meetingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const isCancelled = meeting.status === 'CANCELLED' || meeting.status === 'NO_SHOW';
  const isCompleted = meeting.status === 'COMPLETED';
  const isScheduled = meeting.status === 'SCHEDULED' || meeting.status === 'CONFIRMED' || meeting.status === 'IN_PROGRESS';
  const isPendingReview = meeting.status === 'NEW_REQUEST' || meeting.status === 'PENDING_SCHEDULING' || meeting.status === 'RESCHEDULE_REQUESTED';

  const timelineSteps = [
    {
      id: 'submitted',
      label: 'Request Submitted',
      completed: true,
      timestamp: meeting.createdAt ? new Date(meeting.createdAt).toLocaleString('vi-VN') : undefined,
    },
    {
      id: 'reviewed',
      label: 'Request Reviewed',
      completed: Boolean(meeting.assignment?.assignedSalesName || !isPendingReview),
      timestamp: meeting.assignment?.assignedAt ? new Date(meeting.assignment.assignedAt).toLocaleString('vi-VN') : undefined,
    },
    {
      id: 'scheduled',
      label: 'Meeting Scheduled',
      completed: Boolean(isScheduled || isCompleted),
      timestamp: meeting.scheduling?.scheduledStartTime ? new Date(meeting.scheduling.scheduledStartTime).toLocaleString('vi-VN') : undefined,
    },
    {
      id: 'link',
      label: 'Meeting Link Added',
      completed: Boolean(meeting.scheduling?.meetingUrl),
      timestamp: undefined,
    },
    {
      id: 'completed',
      label: 'Meeting Completed',
      completed: isCompleted,
      timestamp: meeting.outcome?.recordedAt ? new Date(meeting.outcome.recordedAt).toLocaleString('vi-VN') : undefined,
    },
    {
      id: 'followup',
      label: 'Follow-up Created',
      completed: Boolean(meeting.relatedLeadId || meeting.relatedQuoteId),
      timestamp: meeting.relatedQuoteId ? 'Quote Created' : meeting.relatedLeadId ? 'Opportunity Created' : undefined,
    },
  ];
  const hasScheduledTime = Boolean(meeting.scheduling?.scheduledStartTime);
  const hasConfirmedTime = hasScheduledTime && (isScheduled || isCompleted);
  const highlightPriority = meeting.priority === 'URGENT' || meeting.priority === 'HIGH';
  const completedSteps = timelineSteps.filter(step => step.completed).length;

  const getStatusBadgeVariant = (status: string): 'secondary' | 'success' | 'warning' | 'danger' => {
    switch (status) {
      case 'CONFIRMED':
      case 'SCHEDULED':
        return 'success';
      case 'IN_PROGRESS':
      case 'COMPLETED':
        return 'secondary';
      case 'PENDING_SCHEDULING':
      case 'NEW_REQUEST':
      case 'RESCHEDULE_REQUESTED':
        return 'warning';
      case 'CANCELLED':
      case 'NO_SHOW':
        return 'danger';
      default:
        return 'secondary';
    }
  };

  const footer = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {!isCancelled && !isCompleted && (
        <Button variant="outline" onClick={onCancel} className="text-rose-700 hover:text-rose-800">
          {isScheduled ? 'Cancel meeting' : 'Reject request'}
        </Button>
      )}
      {isScheduled && (
        <Button variant="primary" onClick={onRecordOutcome}>
          <CheckCircle2 className="h-4 w-4" /> Record outcome
        </Button>
      )}
      {isPendingReview && !meeting.scheduling?.scheduledStartTime && (
        <Button variant="primary" onClick={onConfirmMeeting}>
          <Calendar className="h-4 w-4" /> Schedule meeting
        </Button>
      )}
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Meeting request details"
      maxWidth="5xl"
      footer={isCancelled || isCompleted ? undefined : footer}
    >
      <div className="space-y-4">
        <header className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-600">{meeting.requestId}</span>
            <Badge variant={getStatusBadgeVariant(meeting.status)}>{formatBadgeLabel(meeting.status)}</Badge>
            {highlightPriority && (
              <Badge variant={meeting.priority === 'URGENT' ? 'danger' : 'warning'}>
                {formatBadgeLabel(meeting.priority)} priority
              </Badge>
            )}
          </div>
          <h3 className="break-words text-lg font-semibold leading-snug tracking-tight text-[#17263A] sm:text-xl">{meeting.topic}</h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
            <span className="inline-flex min-w-0 items-center gap-1.5"><Building2 className="h-4 w-4 shrink-0" /><span className="[overflow-wrap:anywhere]">{meeting.customer.companyName}</span></span>
            <span className="inline-flex min-w-0 items-center gap-1.5"><User className="h-4 w-4 shrink-0" /><span className="[overflow-wrap:anywhere]">{meeting.customer.fullName}</span></span>

          </div>
        </header>

        <nav aria-label="Meeting details" className="grid grid-cols-2 gap-x-3 border-b border-slate-200 sm:flex sm:flex-wrap sm:gap-x-5">
          {([
            ['details', 'Overview'],
            ['scheduling', 'Schedule'],
            ['pipeline', 'Opportunity & quotes'],
            ['notes', 'Notes & history'],
          ] as const).map(([tab, label]) => (
            <button type="button" key={tab} aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}
              className={'min-w-0 cursor-pointer border-b-2 px-1 py-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-focus ' +
                (activeTab === tab ? 'border-primary text-link' : 'border-transparent text-slate-600 hover:text-[#17263A]')}>
              {label}
            </button>
          ))}
        </nav>

        <div className="space-y-5">
          {activeTab === 'details' && (
            <div className="grid gap-3 md:grid-cols-2">
              <Card variant="outline" padding="sm" className="min-w-0 space-y-3">
                <h3 className="text-sm font-semibold text-[#17263A]">
                  Meeting information
                </h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 break-words text-sm lg:grid-cols-3">
                  <div>
                    <span className="block text-xs text-slate-600">Meeting type</span>
                    <span className="font-semibold text-slate-800">
                      {meeting.consultationType === 'SALES_SERVICE' ? 'Sales & service' : formatBadgeLabel(meeting.consultationType || '')}
                    </span>
                  </div>
                  {!hasConfirmedTime && (
                    <div>
                      <span className="block text-xs text-slate-600">Requested date</span>
                      <span className="font-semibold text-slate-800">
                        {meeting.scheduling?.requestedDate || 'Flexible / ASAP'}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="block text-xs text-slate-600">Scheduled time</span>
                    <span className="font-semibold text-emerald-700">
                      {meeting.scheduling?.scheduledStartTime
                        ? new Date(meeting.scheduling.scheduledStartTime).toLocaleString('vi-VN')
                        : 'Pending scheduling'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-600">Duration</span>
                    <span className="font-semibold text-slate-800">{meeting.scheduling?.durationMinutes || 45} minutes</span>
                  </div>
                </div>

                {meeting.requirements?.businessRequirements && (
                  <div className="pt-2 border-t border-slate-200">
                    <span className="mb-1 block text-xs font-semibold text-slate-600">Agenda</span>
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                      {meeting.requirements.businessRequirements}
                    </p>
                  </div>
                )}
              </Card>

              <Card variant="outline" padding="sm" className="min-w-0 space-y-3">
                <h3 className="text-sm font-semibold text-[#17263A]">
                  Legacy scope
                </h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 break-words text-sm lg:grid-cols-3">
                  <div>
                    <span className="block text-xs text-slate-600">Legacy system</span>
                    <span className="font-semibold text-slate-800">
                      {meeting.requirements?.legacySystemType || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-600">Est. screens</span>
                    <span className="font-semibold text-slate-800">
                      {meeting.requirements?.estimatedScreens || 'TBD'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-600">Est. programs</span>
                    <span className="font-semibold text-slate-800">
                      {meeting.requirements?.estimatedPrograms || 'TBD'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-600">Project scale</span>
                    <span className="font-semibold text-slate-800">
                      {formatBadgeLabel(meeting.requirements?.estimatedProjectScale || 'STANDARD')}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-600">Delivery timeline</span>
                    <span className="font-semibold text-slate-800">
                      {meeting.requirements?.expectedTimeline || 'Not specified'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-600">Service mode</span>
                    <span className="font-semibold text-slate-800">
                      {formatBadgeLabel(meeting.requirements?.serviceMode || 'CUSTOMER_SELF_SERVICE')}
                    </span>
                  </div>
                </div>
              </Card>

              {(meeting.customer.email || meeting.customer.phone) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-sm md:col-span-2">
                  <span className="font-semibold text-slate-700">Customer contact</span>
            {meeting.customer.email && <a href={'mailto:' + meeting.customer.email} className="inline-flex max-w-full items-center gap-1.5 text-link hover:underline">
              <Mail className="h-4 w-4 shrink-0" /><span className="[overflow-wrap:anywhere]">{meeting.customer.email}</span>
            </a>}
            {meeting.customer.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4 shrink-0" /><a className="text-link hover:underline" href={'tel:' + meeting.customer.phone}>{meeting.customer.phone}</a></span>}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 md:col-span-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-[#17263A]">
                    Sales rep
                  </h4>
                  {meeting.assignment?.assignedSalesName ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
                      <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span className="text-xs font-bold text-slate-800">
                        {meeting.assignment.assignedSalesName}
                      </span>
                      {meeting.assignment.assignedSalesEmail && (
                        <span className="text-xs text-slate-500">
                          ({meeting.assignment.assignedSalesEmail})
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-amber-700 mt-1">
                      Unassigned
                    </p>
                  )}
                </div>
                <Button variant="outline" onClick={onAssignSales} size="sm">
                  {meeting.assignment?.assignedSalesName ? 'Reassign' : 'Assign sales rep'}
                </Button>
              </div>

              {/* Consultation Outcome (if completed) */}
              {meeting.outcome && (
                <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-emerald-600" />
                      Recorded Consultation Outcome
                    </h4>
                    {meeting.outcome.qualificationScore !== undefined && (
                      <span className="text-xs font-extrabold text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-300">
                        Score: {meeting.outcome.qualificationScore}/100
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    {meeting.outcome.summary}
                  </p>
                  {meeting.outcome.nextSteps && (
                    <div className="text-[11px] text-emerald-700 pt-1 border-t border-emerald-200 font-medium">
                      Next steps: {meeting.outcome.nextSteps}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'scheduling' && (
            <div className="space-y-6">
              {/* Confirmed Appointment Banner */}
              {meeting.scheduling?.scheduledStartTime ? (
                <Card variant="outline" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#244A70]" />
                      <h4 className="text-sm font-semibold text-[#17263A]">Scheduled meeting</h4>
                    </div>
                    <Badge variant="success">
                      {meeting.scheduling.format === 'GOOGLE_MEET' ? 'Google Meet' : formatBadgeLabel(meeting.scheduling.format)}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="block text-xs text-slate-600">Scheduled Start</span>
                      <span className="font-semibold text-[#17263A] text-sm">
                        {new Date(meeting.scheduling.scheduledStartTime).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-slate-600">Duration & Timezone</span>
                      <span className="text-[#17263A] font-medium">
                        {meeting.scheduling?.durationMinutes || 45} mins ({meeting.scheduling?.timezone || 'Asia/Ho_Chi_Minh'})
                      </span>
                    </div>
                  </div>

                  {meeting.scheduling?.meetingUrl ? (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#DCE3EC] pt-3">
                        <a
                          href={meeting.scheduling.meetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
                        >
                          <Video className="w-4 h-4" />
                          Join meeting
                          <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                        </a>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleCopyMeetLink}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          {copiedLink ? 'Copied!' : 'Copy Link'}
                        </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600">No meeting link has been added.</p>
                  )}
                </Card>
              ) : (
                <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center space-y-3">
                  <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">No Confirmed Appointment Yet</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Customer requested {meeting.scheduling?.requestedDate || 'a consultation slot'}.
                    </p>
                  </div>
                </div>
              )}

              <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                {hasConfirmedTime && meeting.scheduling?.requestedDate && (
                  <div>
                    <dt className="text-xs text-slate-600">Requested date</dt>
                    <dd>{meeting.scheduling.requestedDate}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-slate-600">Priority</dt>
                  <dd>{formatBadgeLabel(meeting.priority)}</dd>
                </div>
                {!hasScheduledTime && (
                  <div>
                    <dt className="text-xs text-slate-600">Time zone</dt>
                    <dd>{meeting.scheduling?.timezone || 'Asia/Ho_Chi_Minh'}</dd>
                  </div>
                )}
              </dl>

              <details className="group rounded-lg border border-slate-200 bg-slate-50">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">Meeting progress</span>
                  <span className="text-xs font-normal text-slate-600">{completedSteps} of {timelineSteps.length} complete</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-600 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <ol className="grid gap-3 border-t border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {timelineSteps.map(step => (
                    <li key={step.id} className="flex min-w-0 items-start gap-2 text-sm">
                      <span className={step.completed ? 'text-emerald-700' : 'text-slate-500'} aria-hidden="true">
                        {step.completed ? <Check className="mt-0.5 h-4 w-4" /> : <span className="m-0.5 mt-1 block h-3 w-3 rounded-full border border-current" />}
                      </span>
                      <div>
                        <p className="font-medium text-slate-800"><span className="sr-only">{step.completed ? 'Done: ' : 'Pending: '}</span>{step.label}</p>
                        {step.timestamp && <p className="text-xs text-slate-600">{step.timestamp}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </details>

              {/* Proposed Slots List */}
              {meeting.scheduling?.proposedSlots && meeting.scheduling.proposedSlots.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-[#17263A] uppercase tracking-wider">
                    Proposed Time Slots ({meeting.scheduling.proposedSlots.length})
                  </h4>
                  <div className="space-y-2">
                    {meeting.scheduling.proposedSlots.map((slot, idx) => (
                      <div
                        key={slot.slotId || idx}
                        className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <Clock className="w-4 h-4 text-slate-400" />
                          <div>
                            <span className="font-semibold text-slate-800 block">
                              {new Date(slot.startTime).toLocaleString('vi-VN')} -{' '}
                              {new Date(slot.endTime).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              Proposed by {slot.proposedBy}
                            </span>
                          </div>
                        </div>
                        <Badge variant={slot.status === 'ACCEPTED' ? 'success' : 'secondary'}>
                          {slot.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Scheduling State Machine Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200">
                {!isCancelled && !isCompleted && (
                  <>
                    <Button variant="secondary" onClick={onProposeSlots} className="text-xs">
                      Propose New Time
                    </Button>
                    {(!isPendingReview || hasScheduledTime) && (
                      <Button variant="secondary" onClick={onConfirmMeeting} className="text-xs">
                        {hasScheduledTime ? 'Update meeting link' : 'Schedule meeting'}
                      </Button>
                    )}
                    {meeting.scheduling?.scheduledStartTime && (
                      <Button variant="secondary" onClick={onReschedule} className="text-xs">
                        Reschedule
                      </Button>
                    )}
                  </>
                )}
                {isCancelled && (
                  <span className="text-xs text-rose-600 font-semibold italic">
                    This meeting request has been cancelled and cannot be scheduled.
                  </span>
                )}
                {isCompleted && (
                  <span className="text-xs text-emerald-700 font-semibold italic">
                    This meeting is marked completed.
                  </span>
                )}
              </div>
            </div>
          )}

          {activeTab === 'pipeline' && (
            <div className="space-y-6">
              {/* Sales Opportunity Status */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#17263A] uppercase tracking-wider flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-[#244A70]" />
                    CRM Sales Pipeline Status
                  </h4>
                  {meeting.relatedLeadId ? (
                    <Badge variant="success">
                      Linked to Lead
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      Not Handed Off
                    </Badge>
                  )}
                </div>

                {meeting.relatedLeadId ? (
                  <div className="space-y-2 text-xs">
                    <p className="text-slate-600">
                      This consultation has transitioned into the commercial sales pipeline:
                    </p>
                    <div className="p-3 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-700">
                        Lead Ref: {meeting.relatedOpportunityId || meeting.relatedLeadId}
                      </span>
                      <a
                        href={`/sales/leads/${meeting.relatedLeadId}`}
                        className="text-link hover:underline font-bold text-xs inline-flex items-center gap-1"
                      >
                        Open Lead Dossier
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    <p className="text-slate-600">
                      If the consultation is qualified, transition this account into the active Sales Opportunity pipeline.
                    </p>
                    <Button
                      variant="primary"
                      onClick={onConvertToOpportunity}
                      className="text-xs bg-primary inline-flex items-center gap-1.5"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      Convert to Sales Opportunity
                    </Button>
                  </div>
                )}
              </div>

              {/* Commercial Enterprise Quotation */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#17263A] uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600" />
                    Enterprise Quotation
                  </h4>
                  {meeting.relatedQuoteId ? (
                    <Badge variant="secondary">
                      {meeting.relatedQuoteId}
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      No Quote Generated
                    </Badge>
                  )}
                </div>

                {meeting.relatedQuoteId ? (
                  <div className="space-y-2 text-xs">
                    <p className="text-slate-600">
                      An enterprise quotation is linked to this opportunity. Quotations are reviewed and signed under legal contract workflows.
                    </p>
                    <div className="p-3 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                      <span className="font-mono font-bold text-xs text-slate-800">
                        {meeting.relatedQuoteId}
                      </span>
                      <a
                        href="/sales/quotes"
                        className="text-link hover:underline font-bold text-xs inline-flex items-center gap-1"
                      >
                        View in Quotes & Contracts
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    <p className="text-slate-600">
                      Generate a commercial quote with custom modernization scope, screen capacity tier, and volume pricing.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        onClick={onCreateQuote}
                        className="text-xs inline-flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Draft Enterprise Quotation
                      </Button>
                      <a
                        href="/sales/quotes"
                        className="text-xs inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                      >
                        <FileCheck className="w-3.5 h-3.5 text-blue-600" />
                        Quotes & Contracts
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'notes' && (
            <div className="space-y-6">
              {/* Add Note Form */}
              <form noValidate onSubmit={handleAddNote} className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Add Internal Consultation Note
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Record internal team observations, customer readiness, technical caveats..."
                    rows={2}
                    className="min-w-0 flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-focus"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSubmittingNote || !newNote.trim()}
                    className="self-end bg-[#244A70] text-xs inline-flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Add
                  </Button>
                </div>
              </form>

              {/* Internal Notes Timeline */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-[#17263A] uppercase tracking-wider">
                  Internal Notes ({(meeting.internalNotes || []).length})
                </h4>
                {(!meeting.internalNotes || meeting.internalNotes.length === 0) ? (
                  <p className="text-xs text-slate-400 italic">No internal notes added yet.</p>
                ) : (
                  <div className="space-y-2">
                    {meeting.internalNotes.map((note) => (
                      <div
                        key={note.id}
                        className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="font-semibold text-slate-700">{note.authorName}</span>
                          <span>{new Date(note.createdAt).toLocaleString('vi-VN')}</span>
                        </div>
                        <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Complete Audit & Activity Timeline */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <h4 className="text-xs font-bold text-[#17263A] uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-slate-400" />
                  Meeting Lifecycle History ({(meeting.meetingHistory || []).length})
                </h4>
                <div className="space-y-2 text-xs">
                  {(meeting.meetingHistory || []).map((hist, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-2.5 rounded-lg bg-white border border-slate-100">
                      <span className="w-2 h-2 rounded-full bg-[#244A70] mt-1.5 shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-700">{hist.action}</span>
                          <span className="text-slate-400">
                            {new Date(hist.timestamp).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        {hist.details && (
                          <p className="text-slate-600 text-xs mt-0.5">{hist.details}</p>
                        )}
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          by {hist.performedBy}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </Modal>
  );
};
