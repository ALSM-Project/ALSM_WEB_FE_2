import { NativeSelect } from '@/shared/ui/NativeSelect';
import { useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { Button, Modal } from '@/shared/ui';
import type { MeetingFormat, MeetingRequest } from '../types/meeting-request';

interface ConfirmMeetingModalProps {
  meeting: MeetingRequest;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    scheduledStartTime: string;
    scheduledEndTime: string;
    format: MeetingFormat;
    customMeetingUrl?: string;
    createGoogleMeet: boolean;
  }) => Promise<void>;
  isSubmitting: boolean;
  calendarConnected: boolean;
}

const fieldControlClass = 'rounded-md border border-[#DCE3EC] bg-white px-3 py-2 text-sm text-[#17263A] focus:outline-none focus:ring-2 focus:ring-focus/25';
const fieldClass = `mt-1.5 block w-full ${fieldControlClass}`;

function localInputDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function ConfirmMeetingModal({
  meeting, isOpen, onClose, onSubmit, isSubmitting, calendarConnected,
}: ConfirmMeetingModalProps) {
  const schedule = meeting.scheduling;
  const dateForRequest = schedule.requestedDate?.slice(0, 10) || localInputDateTime(new Date()).slice(0, 10);
  const requestedStart = (schedule.requestedTime || '10:00').slice(0, 5);
  const initialStart = new Date(schedule.scheduledStartTime || (dateForRequest + 'T' + requestedStart));
  const validStart = Number.isFinite(initialStart.getTime()) ? initialStart : new Date();
  const scheduledEnd = new Date(schedule.scheduledEndTime || '');
  const initialEnd = Number.isFinite(scheduledEnd.getTime()) ? scheduledEnd
    : new Date(validStart.getTime() + (schedule.durationMinutes || 45) * 60_000);
  const [date, setDate] = useState(() => localInputDateTime(validStart).slice(0, 10));
  const [startTime, setStartTime] = useState(() => localInputDateTime(validStart).slice(11));
  const [endTime, setEndTime] = useState(() => localInputDateTime(initialEnd).slice(11));
  const [format, setFormat] = useState<MeetingFormat>(schedule.format || 'GOOGLE_MEET');
  const [createGoogleMeet, setCreateGoogleMeet] = useState(calendarConnected && !schedule.meetingUrl);
  const [customMeetingUrl, setCustomMeetingUrl] = useState(schedule.meetingUrl || '');
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const start = new Date(date + 'T' + startTime);
    const end = new Date(date + 'T' + endTime);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setError('End time must be after start time.');
      return;
    }
    const link = customMeetingUrl.trim();
    if (link && !/^https?:\/\/\S+$/i.test(link)) {
      setError('Enter a meeting URL starting with https:// or http://.');
      return;
    }

    try {
      await onSubmit({
        scheduledStartTime: start.toISOString(),
        scheduledEndTime: end.toISOString(),
        format,
        customMeetingUrl: link || undefined,
        createGoogleMeet: format === 'GOOGLE_MEET' && calendarConnected && createGoogleMeet && !link,
      });
      onClose();
    } catch (error) {
      setError(isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message || 'Could not confirm the meeting. Try again.'
        : error instanceof Error ? error.message : 'Could not confirm the meeting. Try again.');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!isSubmitting) onClose(); }} title="Confirm meeting" maxWidth="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">
          {meeting.customer.companyName} <span className="ml-1 text-slate-500">· {meeting.requestId}</span>
        </p>
        <div className="grid grid-cols-2 gap-3 text-sm font-medium text-[#17263A]">
          <label className="col-span-2">Meeting date
            <input type="date" value={date} onChange={event => setDate(event.target.value)} className={fieldClass} required />
          </label>
          <label>Start time
            <input type="time" value={startTime} onChange={event => setStartTime(event.target.value)} className={fieldClass} required />
          </label>
          <label>End time
            <input type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className={fieldClass} required />
          </label>
        </div>
        <label className="block text-sm font-medium text-[#17263A]">Meeting platform
          <NativeSelect variant="default" value={format} onChange={event => setFormat(event.target.value as MeetingFormat)} wrapperClassName="mt-1.5 block w-full" className={fieldControlClass}>
            <option value="GOOGLE_MEET">Google Meet</option>
            <option value="TEAMS">Microsoft Teams</option>
            <option value="ZOOM">Zoom</option>
            <option value="PHONE">Phone conference</option>
            <option value="IN_PERSON">In person</option>
          </NativeSelect>
        </label>
        {format === 'GOOGLE_MEET' && (calendarConnected ? (
          <label className="flex items-center gap-2 text-sm text-[#17263A]">
            <input type="checkbox" checked={createGoogleMeet} disabled={Boolean(customMeetingUrl.trim())}
              onChange={event => setCreateGoogleMeet(event.target.checked)} />
            Create a Google Meet link automatically
          </label>
        ) : <p className="text-sm text-slate-600">Add an existing Google Meet link below.</p>)}
        <label className="block text-sm font-medium text-[#17263A]">Meeting link <span className="font-normal text-slate-500">(optional)</span>
          <input type="url" value={customMeetingUrl} onChange={event => setCustomMeetingUrl(event.target.value)}
            placeholder="https://" className={fieldClass} />
        </label>
        {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[#DCE3EC] pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={isSubmitting} isLoading={isSubmitting}>Confirm meeting</Button>
        </div>
      </form>
    </Modal>
  );
}
