import { apiClient } from '@/services/api/apiClient';
import type {
  ConsultationTypeConfig,
  CreateMeetingRequestPayload,
  ListMeetingRequestsResponse,
  MeetingFormat,
  MeetingPriority,
  MeetingRequest,
  MeetingRequestStatus,
} from '../types/meeting-request';

type MeetingRequestResponse = Omit<MeetingRequest, 'id'> & { id?: string };

function normalizeMeeting(meeting: MeetingRequestResponse): MeetingRequest {
  return { ...meeting, id: meeting.id || meeting._id || meeting.requestId };
}

function meetingPath(id: string) {
  if (!id) throw new Error('Meeting request ID is missing. Refresh the list and try again.');
  return `/meeting-requests/${encodeURIComponent(id)}`;
}

export const meetingRequestsApi = {
  listMeetingRequests: (params?: {
    search?: string;
    status?: MeetingRequestStatus | '';
    consultationType?: string;
    priority?: MeetingPriority | '';
    assignedSalesId?: string;
    startDate?: string;
    endDate?: string;
    cursor?: string;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<ListMeetingRequestsResponse> => {
    const qs = new URLSearchParams();
    if (params?.search) qs.append('search', params.search);
    if (params?.status) qs.append('status', params.status);
    if (params?.consultationType) qs.append('consultationType', params.consultationType);
    if (params?.priority) qs.append('priority', params.priority);
    if (params?.assignedSalesId) qs.append('assignedSalesId', params.assignedSalesId);
    if (params?.startDate) qs.append('startDate', params.startDate);
    if (params?.endDate) qs.append('endDate', params.endDate);
    if (params?.cursor) qs.append('cursor', params.cursor);
    if (params?.limit) qs.append('limit', String(params.limit));
    if (params?.sortBy) qs.append('sortBy', params.sortBy);
    if (params?.sortOrder) qs.append('sortOrder', params.sortOrder);
    const query = qs.toString();
    return apiClient
      .get<Omit<ListMeetingRequestsResponse, 'items'> & { items: MeetingRequestResponse[] }>(`/meeting-requests${query ? `?${query}` : ''}`)
      .then(response => ({ ...response, items: response.items.map(normalizeMeeting) }));
  },

  getMeetingRequest: (id: string): Promise<MeetingRequest> =>
    apiClient.get<MeetingRequestResponse>(meetingPath(id)).then(normalizeMeeting),

  createMeetingRequest: (payload: CreateMeetingRequestPayload): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>('/meeting-requests', payload).then(normalizeMeeting),

  getConsultationTypes: (): Promise<ConsultationTypeConfig[]> =>
    apiClient.get<ConsultationTypeConfig[]>('/meeting-requests/consultation-types'),

  getCalendarStatus: (): Promise<{ isEnabled: boolean; calendarUserEmail?: string }> =>
    apiClient.get<{ isEnabled: boolean; calendarUserEmail?: string }>('/meeting-requests/calendar-status'),

  assignSales: (
    id: string,
    payload: { salesUserId: string; salesName?: string; salesEmail?: string; note?: string }
  ): Promise<MeetingRequest> =>
    apiClient.patch<MeetingRequestResponse>(`${meetingPath(id)}/assign`, payload).then(normalizeMeeting),

  proposeMeetingSlots: (
    id: string,
    payload: { slots: Array<{ startTime: string; endTime: string }>; message?: string }
  ): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>(`${meetingPath(id)}/propose-slots`, payload).then(normalizeMeeting),

  confirmMeeting: (
    id: string,
    payload: {
      scheduledStartTime: string;
      scheduledEndTime: string;
      format?: MeetingFormat;
      customMeetingUrl?: string;
      createGoogleMeet?: boolean;
    }
  ): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>(`${meetingPath(id)}/confirm`, payload).then(normalizeMeeting),

  rescheduleMeeting: (
    id: string,
    payload: { scheduledStartTime: string; scheduledEndTime: string; reason: string }
  ): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>(`${meetingPath(id)}/reschedule`, payload).then(normalizeMeeting),

  cancelMeeting: (id: string, reason: string): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>(`${meetingPath(id)}/cancel`, { reason }).then(normalizeMeeting),

  addInternalNote: (id: string, content: string): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>(`${meetingPath(id)}/notes`, { content }).then(normalizeMeeting),

  recordOutcome: (
    id: string,
    payload: { summary: string; qualificationScore?: number; nextSteps?: string }
  ): Promise<MeetingRequest> =>
    apiClient.post<MeetingRequestResponse>(`${meetingPath(id)}/record-outcome`, payload).then(normalizeMeeting),

  convertToOpportunity: (
    id: string,
    payload: { title?: string; estimatedValue?: number; notes?: string }
  ): Promise<{ meeting: MeetingRequest; leadId: string }> =>
    apiClient.post<{ meeting: MeetingRequestResponse; leadId: string }>(
      `${meetingPath(id)}/convert-to-opportunity`,
      payload
    ).then(response => ({ ...response, meeting: normalizeMeeting(response.meeting) })),

  createEnterpriseQuote: (
    id: string,
    payload: {
      planName: string;
      amount: number;
      discountPercent?: number;
      discountReason?: string;
      projectScope?: string;
    }
  ): Promise<{ meeting: MeetingRequest; quoteId: string; quoteNumber: string }> =>
    apiClient.post<{ meeting: MeetingRequestResponse; quoteId: string; quoteNumber: string }>(
      `${meetingPath(id)}/create-quote`,
      payload
    ).then(response => ({ ...response, meeting: normalizeMeeting(response.meeting) })),
};
