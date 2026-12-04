import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { AuthUser, Room, Booking } from '../types';
import {
  LogOut, Settings, Calendar, Clock, Trash2, Plus, X, Pencil,
  CheckCircle, AlertCircle, ChevronRight, Monitor,
  ChevronLeft, LayoutList, LayoutGrid, Grid3X3, CalendarDays
} from 'lucide-react';

interface Props {
  user: AuthUser;
  onLogout: () => void;
  onAdmin: () => void;
  onTablet: () => void;
}

const TZ = 'Asia/Colombo';

function toSLDate(dt: string | Date) {
  return new Date(dt).toLocaleDateString('en-CA', { timeZone: TZ });
}

function formatDateTime(dt: string) {
  return new Date(dt).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
    timeZone: TZ,
  });
}

function formatTime(dt: string) {
  return new Date(dt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
}

function formatDate(dt: string) {
  return new Date(dt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ });
}

function isSameDay(a: string, b: string) {
  return toSLDate(a) === toSLDate(b);
}

// Convert "YYYY-MM-DDTHH:mm" (local browser time) to ISO string assuming it's Colombo time
function localInputToISO(localDateTime: string) {
  // localDateTime is "YYYY-MM-DDTHH:mm" in the browser's timezone
  // We want to interpret this as Asia/Colombo time and return an ISO string (UTC)
  const [datePart, timePart] = localDateTime.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  // Create a date assuming Colombo timezone, then get UTC components
  // Colombo is UTC+5:30, so we subtract 5h30m to get UTC
  const colomboOffsetMinutes = 5 * 60 + 30; // 330 minutes
  const utcMs = Date.UTC(year, month - 1, day, hour, minute) - colomboOffsetMinutes * 60 * 1000;
  return new Date(utcMs).toISOString();
}

// Convert an ISO (UTC) string to "YYYY-MM-DDTHH:mm" in Colombo time for datetime-local inputs
function isoToLocalInput(iso: string) {
  const colomboOffsetMinutes = 5 * 60 + 30;
  return new Date(new Date(iso).getTime() + colomboOffsetMinutes * 60 * 1000).toISOString().slice(0, 16);
}

function isNow(start: string, end: string) {
  const now = Date.now();
  return new Date(start).getTime() <= now && now <= new Date(end).getTime();
}

function isUpcoming(start: string) {
  return new Date(start).getTime() > Date.now();
}

// Calendar helper functions
function getHoursInDay() {
  const hours = [];
  for (let h = 7; h <= 20; h++) {
    hours.push(h);
  }
  return hours;
}

function getSLTimeString(hour: number, minute: number = 0): string {
  return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
}

function parseTimeFromISO(iso: string): { hour: number; minute: number } {
  const date = new Date(iso);
  const colomboTime = new Date(date.toLocaleString('en-US', { timeZone: TZ }));
  return { hour: colomboTime.getHours(), minute: colomboTime.getMinutes() };
}

function getStartOfDateISO(dateStr: string): string {
  // dateStr is YYYY-MM-DD in Colombo
  const [year, month, day] = dateStr.split('-').map(Number);
  const colomboOffsetMinutes = 5 * 60 + 30;
  const utcMs = Date.UTC(year, month - 1, day, 0, 0) - colomboOffsetMinutes * 60 * 1000;
  return new Date(utcMs).toISOString();
}

function getEndOfDateISO(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const colomboOffsetMinutes = 5 * 60 + 30;
  const utcMs = Date.UTC(year, month - 1, day, 23, 59, 59) - colomboOffsetMinutes * 60 * 1000;
  return new Date(utcMs).toISOString();
}

// Month/Week calendar helpers
function getDaysInMonth(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const days: Date[] = [];

  // Include days from previous month to fill first week
  const firstDayOfWeek = firstDay.getDay(); // 0 = Sunday
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    days.push(new Date(year, month, -i));
  }

  // All days of the month
  for (let d = 1; d <= lastDay.getDate(); d++) {
    days.push(new Date(year, month, d));
  }

  // Fill remaining days to complete the grid (6 rows = 42 days)
  const remaining = 42 - days.length;
  for (let i = 1; i <= remaining; i++) {
    days.push(new Date(year, month + 1, i));
  }

  return days;
}

function getWeekDays(centerDate: string): string[] {
  const d = new Date(centerDate + 'T12:00:00');
  const dayOfWeek = d.getDay();
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(d);
    date.setDate(d.getDate() - dayOfWeek + i);
    days.push(toSLDate(date));
  }
  return days;
}

type Toast = { id: number; type: 'success' | 'error'; message: string };
type ViewMode = 'day' | 'week' | 'month' | 'list';

export default function DashboardPage({ user, onLogout, onAdmin, onTablet }: Props) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState<string>(() => toSLDate(new Date()));
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const [form, setForm] = useState({ title: '', start: '', end: '' });
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<Booking | null>(null);

  const calendarRef = useRef<HTMLDivElement>(null);
  const [currentTimePosition, setCurrentTimePosition] = useState<number | null>(null);

  const toast = (type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  };

  const fetchRooms = useCallback(async () => {
    const { data, error } = await supabase.from('rooms').select('*').order('name');
    if (error) { toast('error', 'Failed to load rooms.'); return; }
    const list = (data ?? []) as Room[];
    setRooms(list);
    if (list.length > 0 && !selectedRoom) setSelectedRoom(list[0]);
  }, [selectedRoom]);

  const fetchBookings = useCallback(async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select('*, rooms(name)')
      .order('start_time');
    if (error) { toast('error', 'Failed to load bookings.'); return; }
    setBookings((data ?? []) as Booking[]);
  }, []);

  useEffect(() => {
    fetchRooms();
    fetchBookings();
  }, [fetchRooms, fetchBookings]);

  const roomBookings = bookings.filter((b) => b.room_id === selectedRoom?.id);

  const hasConflict = (start: string, end: string, ignoreId?: string) =>
    roomBookings.some(
      (b) => b.id !== ignoreId && !(new Date(end) <= new Date(b.start_time) || new Date(start) >= new Date(b.end_time))
    );

  // Users can edit their own bookings; admins can edit any booking
  const canEdit = (b: Booking) => b.booked_by === user.username || user.role === 'admin';

  const closeForm = () => {
    setShowForm(false);
    setEditing(null);
    setForm({ title: '', start: '', end: '' });
  };

  const openEdit = (b: Booking) => {
    if (!canEdit(b)) return;
    setEditing(b);
    setForm({ title: b.title, start: isoToLocalInput(b.start_time), end: isoToLocalInput(b.end_time) });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    if (!form.title.trim() || !form.start || !form.end) {
      toast('error', 'Please fill in all fields.');
      return;
    }
    // Convert from browser local input to ISO (interpreting input as Colombo time)
    const startISO = localInputToISO(form.start);
    const endISO = localInputToISO(form.end);
    if (new Date(endISO) <= new Date(startISO)) {
      toast('error', 'End time must be after start time.');
      return;
    }
    if (hasConflict(startISO, endISO, editing?.id)) {
      toast('error', 'This time slot conflicts with an existing booking.');
      return;
    }

    if (editing) {
      if (!canEdit(editing)) {
        toast('error', 'You can only edit meetings you scheduled.');
        return;
      }
      setSubmitting(true);
      let query = supabase
        .from('bookings')
        .update({ title: form.title.trim(), start_time: startISO, end_time: endISO })
        .eq('id', editing.id);
      if (user.role !== 'admin') query = query.eq('booked_by', user.username);
      const { data, error } = await query.select();
      setSubmitting(false);
      if (error || !data || data.length === 0) { toast('error', 'Failed to update booking.'); return; }
      toast('success', 'Booking updated successfully!');
      closeForm();
      fetchBookings();
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from('bookings').insert({
      room_id: selectedRoom.id,
      title: form.title.trim(),
      start_time: startISO,
      end_time: endISO,
      booked_by: user.username,
    });
    setSubmitting(false);

    if (error) { toast('error', 'Failed to create booking.'); return; }
    toast('success', 'Room booked successfully!');
    setForm({ title: '', start: '', end: '' });
    setShowForm(false);
    fetchBookings();
  };

  const handleCancel = async (id: string) => {
    if (editing?.id === id) closeForm();
    const { error } = await supabase.from('bookings').delete().eq('id', id);
    if (error) { toast('error', 'Failed to cancel booking.'); return; }
    toast('success', 'Booking cancelled.');
    fetchBookings();
  };

  const getRoomStatus = (room: Room) => {
    const now = bookings.find((b) => b.room_id === room.id && isNow(b.start_time, b.end_time));
    return now ? 'busy' : 'free';
  };

  const today = toSLDate(new Date());
  const todayBookings = roomBookings.filter((b) => isSameDay(b.start_time, today));
  const upcomingBookings = roomBookings.filter((b) => isUpcoming(b.start_time) && !isSameDay(b.start_time, today));
  const currentMeeting = roomBookings.find((b) => isNow(b.start_time, b.end_time));

  // Calendar view state
  const selectedDateBookings = useMemo(() => {
    return roomBookings.filter((b) => isSameDay(b.start_time, selectedDate));
  }, [roomBookings, selectedDate]);

  // Week view days
  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  // Month view days
  const monthDays = useMemo(() => getDaysInMonth(viewMonth.year, viewMonth.month), [viewMonth]);

  const goToPrevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(toSLDate(d));
  };

  const goToNextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    setSelectedDate(toSLDate(d));
  };

  const goToPrevWeek = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 7);
    setSelectedDate(toSLDate(d));
  };

  const goToNextWeek = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 7);
    setSelectedDate(toSLDate(d));
  };

  const goToPrevMonth = () => {
    setViewMonth((prev) => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 };
      }
      return { ...prev, month: prev.month - 1 };
    });
  };

  const goToNextMonth = () => {
    setViewMonth((prev) => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 };
      }
      return { ...prev, month: prev.month + 1 };
    });
  };

  const goToToday = () => {
    setSelectedDate(today);
    const d = new Date();
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  // Current time indicator for calendar
  useEffect(() => {
    const updateCurrentTime = () => {
      if (selectedDate === today && calendarRef.current) {
        const now = new Date();
        const colomboTime = new Date(now.toLocaleString('en-US', { timeZone: TZ }));
        const hours = colomboTime.getHours();
        const minutes = colomboTime.getMinutes();
        // Calculate position (7 AM = 0, each hour = 60px)
        if (hours >= 7 && hours <= 20) {
          const position = (hours - 7) * 60 + minutes;
          setCurrentTimePosition(position);
        } else {
          setCurrentTimePosition(null);
        }
      } else {
        setCurrentTimePosition(null);
      }
    };
    updateCurrentTime();
    const interval = setInterval(updateCurrentTime, 60000);
    return () => clearInterval(interval);
  }, [selectedDate, today]);

  // Click on time slot to create booking
  const handleTimeSlotClick = (hour: number) => {
    const [year, month, day] = selectedDate.split('-').map(Number);
    const startDateTime = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}T${hour.toString().padStart(2, '0')}:00`;
    const endHour = hour < 20 ? hour + 1 : 20;
    const endDateTime = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}T${endHour.toString().padStart(2, '0')}:00`;
    setEditing(null);
    setForm({ title: '', start: startDateTime, end: endDateTime });
    setShowForm(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Toasts */}
      <div className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium pointer-events-auto animate-fade-in ${
              t.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            {t.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            )}
            {t.message}
          </div>
        ))}
      </div>

      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/slim.png" alt="SLIM" className="h-7 object-contain" />
            <span className="hidden sm:block text-sm text-gray-400">|</span>
            <span className="hidden sm:block text-sm font-medium text-gray-700">Boardroom Booking</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:block text-sm text-gray-500">
              Welcome, <span className="font-semibold text-gray-800">{user.username}</span>
              {user.role === 'admin' && (
                <span className="ml-1.5 text-xs bg-[#00AEEF]/10 text-[#00AEEF] font-semibold px-1.5 py-0.5 rounded">
                  Admin
                </span>
              )}
            </span>

            <button
              onClick={onTablet}
              title="Tablet View"
              className="p-2 text-gray-500 hover:text-[#00AEEF] hover:bg-sky-50 rounded-lg transition"
            >
              <Monitor className="w-4 h-4" />
            </button>

            {user.role === 'admin' && (
              <button
                onClick={onAdmin}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
              >
                <Settings className="w-4 h-4" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
        {/* Sidebar — Room list */}
        <aside className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Meeting Rooms</h2>
            </div>
            {rooms.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">No rooms configured.</p>
            ) : (
              <ul>
                {rooms.map((room) => {
                  const status = getRoomStatus(room);
                  const active = selectedRoom?.id === room.id;
                  return (
                    <li key={room.id}>
                      <button
                        onClick={() => { setSelectedRoom(room); closeForm(); }}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition border-l-2 ${
                          active
                            ? 'bg-sky-50 border-[#00AEEF]'
                            : 'border-transparent hover:bg-gray-50'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            status === 'busy' ? 'bg-red-400' : 'bg-emerald-400'
                          }`}
                        />
                        <span className={`flex-1 text-sm font-medium ${active ? 'text-[#00AEEF]' : 'text-gray-700'}`}>
                          {room.name}
                        </span>
                        <span className={`text-xs font-medium ${status === 'busy' ? 'text-red-500' : 'text-emerald-600'}`}>
                          {status === 'busy' ? 'In Use' : 'Free'}
                        </span>
                        {active && <ChevronRight className="w-4 h-4 text-[#00AEEF]" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Quick stats */}
          {selectedRoom && (
            <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Today's Overview</h3>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Bookings today</span>
                <span className="font-semibold text-gray-800">{todayBookings.length}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Upcoming</span>
                <span className="font-semibold text-gray-800">{upcomingBookings.length}</span>
              </div>
              {currentMeeting && (
                <div className="bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                  <p className="text-xs font-semibold text-red-700 mb-0.5">Currently in use</p>
                  <p className="text-xs text-red-600">{currentMeeting.title}</p>
                  <p className="text-xs text-red-500 mt-0.5">Until {formatTime(currentMeeting.end_time)}</p>
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Main content */}
        <main className="space-y-5">
          {selectedRoom ? (
            <>
              {/* Room header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-gray-900">{selectedRoom.name}</h1>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {currentMeeting
                      ? `In meeting until ${formatTime(currentMeeting.end_time)}`
                      : 'Available'}
                  </p>
                </div>
                <button
                  onClick={() => (showForm ? closeForm() : setShowForm(true))}
                  className="flex items-center gap-2 px-4 py-2 bg-[#00AEEF] hover:bg-[#0098D4] text-white text-sm font-semibold rounded-lg transition"
                >
                  {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {showForm ? 'Cancel' : 'New Booking'}
                </button>
              </div>

              {/* Booking form */}
              {showForm && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <div className="mb-4">
                    <h2 className="text-sm font-semibold text-gray-700">
                      {editing ? 'Edit Booking' : `Book ${selectedRoom.name}`}
                    </h2>
                    {editing && (
                      <p className="text-xs text-gray-400 mt-0.5">
                        Scheduled by {editing.booked_by}
                        {editing.booked_by !== user.username && user.role === 'admin' && ' · editing as admin'}
                      </p>
                    )}
                  </div>
                  <form onSubmit={handleBook} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Meeting Title</label>
                      <input
                        type="text"
                        placeholder="e.g. Marketing Strategy Review"
                        value={form.title}
                        onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Start Time</label>
                      <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="datetime-local"
                          value={form.start}
                          onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
                          className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">End Time</label>
                      <div className="relative">
                        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="datetime-local"
                          value={form.end}
                          onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                          className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2">
                      {editing && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Cancel "${editing.title}"?`)) handleCancel(editing.id);
                            }}
                            className="mr-auto flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete Booking
                          </button>
                          <button
                            type="button"
                            onClick={closeForm}
                            className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition"
                          >
                            Discard
                          </button>
                        </>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2 bg-[#00AEEF] hover:bg-[#0098D4] text-white text-sm font-semibold rounded-lg transition disabled:opacity-60"
                      >
                        {editing
                          ? (submitting ? 'Saving...' : 'Save Changes')
                          : (submitting ? 'Booking...' : 'Confirm Booking')}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* View Toggle and Calendar Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3">
                <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-lg">
                  <button
                    onClick={() => setViewMode('day')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition ${
                      viewMode === 'day'
                        ? 'bg-white text-[#00AEEF] shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    title="Day view"
                  >
                    <LayoutGrid className="w-4 h-4" />
                    <span className="hidden sm:inline">Day</span>
                  </button>
                  <button
                    onClick={() => setViewMode('week')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition ${
                      viewMode === 'week'
                        ? 'bg-white text-[#00AEEF] shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    title="Week view"
                  >
                    <CalendarDays className="w-4 h-4" />
                    <span className="hidden sm:inline">Week</span>
                  </button>
                  <button
                    onClick={() => setViewMode('month')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition ${
                      viewMode === 'month'
                        ? 'bg-white text-[#00AEEF] shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    title="Month view"
                  >
                    <Grid3X3 className="w-4 h-4" />
                    <span className="hidden sm:inline">Month</span>
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition ${
                      viewMode === 'list'
                        ? 'bg-white text-[#00AEEF] shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                    title="List view"
                  >
                    <LayoutList className="w-4 h-4" />
                    <span className="hidden sm:inline">List</span>
                  </button>
                </div>

                {/* Navigation for each view */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={viewMode === 'month' ? goToPrevMonth : viewMode === 'week' ? goToPrevWeek : goToPrevDay}
                    className="p-1.5 hover:bg-gray-100 rounded-lg transition"
                    title={viewMode === 'month' ? 'Previous month' : viewMode === 'week' ? 'Previous week' : 'Previous day'}
                  >
                    <ChevronLeft className="w-4 h-4 text-gray-600" />
                  </button>
                  <button
                    onClick={goToToday}
                    className={`px-3 py-1 text-sm font-medium rounded-lg transition ${
                      selectedDate === today
                        ? 'bg-[#00AEEF] text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    onClick={viewMode === 'month' ? goToNextMonth : viewMode === 'week' ? goToNextWeek : goToNextDay}
                    className="p-1.5 hover:bg-gray-100 rounded-lg transition"
                    title={viewMode === 'month' ? 'Next month' : viewMode === 'week' ? 'Next week' : 'Next day'}
                  >
                    <ChevronRight className="w-4 h-4 text-gray-600" />
                  </button>
                  {viewMode !== 'month' && (
                    <span className="text-sm font-semibold text-gray-800 ml-2">
                      {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-GB', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                  {viewMode === 'month' && (
                    <span className="text-sm font-semibold text-gray-800 ml-2">
                      {new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString('en-GB', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                </div>
              </div>

              {/* Day View */}
              {viewMode === 'day' && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="relative" ref={calendarRef}>
                    <div className="relative">
                      {getHoursInDay().map((hour, idx) => (
                        <div
                          key={hour}
                          className={`flex border-b border-gray-100 ${idx % 2 === 0 ? 'bg-gray-50/50' : ''}`}
                          style={{ height: '60px' }}
                        >
                          <div className="w-16 shrink-0 pr-3 py-1 text-right">
                            <span className="text-xs text-gray-400 font-medium">
                              {hour.toString().padStart(2, '0')}:00
                            </span>
                          </div>
                          <div
                            className="flex-1 border-l border-gray-100 cursor-pointer hover:bg-[#00AEEF]/5 transition"
                            onClick={() => handleTimeSlotClick(hour)}
                          />
                        </div>
                      ))}

                      {selectedDateBookings.map((booking) => {
                        const start = parseTimeFromISO(booking.start_time);
                        const end = parseTimeFromISO(booking.end_time);
                        const startMinutes = Math.max(0, (start.hour - 7) * 60 + start.minute - 0);
                        const endMinutes = Math.min((20 - 7) * 60, (end.hour - 7) * 60 + end.minute);
                        const height = Math.max(20, endMinutes - startMinutes);
                        const isActive = isNow(booking.start_time, booking.end_time);

                        return (
                          <div
                            key={booking.id}
                            className={`absolute left-16 right-2 rounded-lg shadow-sm overflow-hidden cursor-pointer transition-transform hover:scale-[1.02] ${
                              isActive ? 'ring-2 ring-red-400 z-20' : 'z-10'
                            }`}
                            style={{ top: `${startMinutes}px`, height: `${height}px` }}
                            title={canEdit(booking) ? 'Click to edit' : `Booked by ${booking.booked_by}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEdit(booking);
                            }}
                          >
                            <div className={`h-full px-2 py-1 flex flex-col ${
                              isActive
                                ? 'bg-gradient-to-r from-red-500 to-red-400 text-white'
                                : 'bg-gradient-to-r from-[#00AEEF] to-[#0098D4] text-white'
                            }`}>
                              <p className="text-xs font-semibold truncate leading-tight">{booking.title}</p>
                              {height > 40 && (
                                <p className="text-[10px] opacity-80 truncate">
                                  {getSLTimeString(start.hour, start.minute)} – {getSLTimeString(end.hour, end.minute)}
                                </p>
                              )}
                              {height > 55 && <p className="text-[10px] opacity-70 truncate">{booking.booked_by}</p>}
                            </div>
                          </div>
                        );
                      })}

                      {currentTimePosition !== null && (
                        <div className="absolute left-16 right-0 z-30 pointer-events-none" style={{ top: `${currentTimePosition}px` }}>
                          <div className="flex items-center">
                            <div className="w-2 h-2 rounded-full bg-red-500 -ml-1" />
                            <div className="flex-1 h-0.5 bg-red-500" />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Week View */}
              {viewMode === 'week' && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="grid grid-cols-[60px_repeat(7,1fr)]">
                    {/* Week header */}
                    <div className="border-b border-gray-200 bg-gray-50" />
                    {weekDays.map((dayStr, idx) => {
                      const d = new Date(dayStr + 'T12:00:00');
                      const isToday = dayStr === today;
                      const isSelected = dayStr === selectedDate;
                      return (
                        <div
                          key={dayStr}
                          className={`border-b border-gray-200 p-2 text-center cursor-pointer transition ${
                            isToday ? 'bg-[#00AEEF]/10' : idx === 0 || idx === 6 ? 'bg-gray-50' : 'bg-gray-50/50'
                          } ${isSelected ? 'ring-inset ring-2 ring-[#00AEEF]' : ''}`}
                          onClick={() => setSelectedDate(dayStr)}
                        >
                          <p className="text-[10px] font-medium text-gray-500 uppercase">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</p>
                          <p className={`text-sm font-bold ${isToday ? 'text-[#00AEEF]' : 'text-gray-800'}`}>
                            {d.getDate()}
                          </p>
                        </div>
                      );
                    })}

                    {/* Time slots for each day */}
                    {getHoursInDay().map((hour, hourIdx) => (
                      <React.Fragment key={hour}>
                        <div className={`border-b border-gray-100 pr-3 py-1 text-right ${hourIdx % 2 === 0 ? 'bg-gray-50/50' : ''}`}>
                          <span className="text-[10px] text-gray-400 font-medium">
                            {hour.toString().padStart(2, '0')}:00
                          </span>
                        </div>
                        {weekDays.map((dayStr, dayIdx) => (
                          <div
                            key={dayStr}
                            className={`border-b border-l border-gray-100 min-h-[40px] cursor-pointer hover:bg-[#00AEEF]/5 transition ${
                              hourIdx % 2 === 0 ? 'bg-gray-50/30' : ''
                            } ${dayIdx === 0 || dayIdx === 6 ? 'bg-gray-50/50' : ''}`}
                            onClick={() => {
                              const [y, m, d] = dayStr.split('-').map(Number);
                              const startDateTime = `${y}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}T${hour.toString().padStart(2, '0')}:00`;
                              const endHour = hour < 20 ? hour + 1 : 20;
                              const endDateTime = `${y}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}T${endHour.toString().padStart(2, '0')}:00`;
                              setForm({ title: '', start: startDateTime, end: endDateTime });
                              setShowForm(true);
                            }}
                          />
                        ))}
                      </React.Fragment>
                    ))}

                    {/* Booking blocks overlay */}
                    <div className="col-span-8 row-span-full relative pointer-events-none" style={{ gridRow: '2 / -1' }}>
                      {weekDays.map((dayStr, dayIdx) => {
                        const dayBookings = roomBookings.filter((b) => isSameDay(b.start_time, dayStr));
                        return dayBookings.map((booking) => {
                          const start = parseTimeFromISO(booking.start_time);
                          const end = parseTimeFromISO(booking.end_time);
                          const startMinutes = Math.max(0, (start.hour - 7) * 60 + start.minute);
                          const endMinutes = Math.min(14 * 60, (end.hour - 7) * 60 + end.minute);
                          const hourHeight = 40; // week view uses shorter rows
                          const isActive = dayStr === today && isNow(booking.start_time, booking.end_time);

                          return (
                            <div
                              key={booking.id}
                              className={`absolute rounded text-[10px] pointer-events-auto cursor-pointer ${
                                isActive
                                  ? 'bg-red-500 text-white ring-2 ring-red-400'
                                  : 'bg-[#00AEEF] text-white'
                              }`}
                              style={{
                                left: `calc(${(100 / 8) * (dayIdx + 1)}% + 4px)`,
                                width: `calc(${100 / 8}% - 8px)`,
                                top: `${startMinutes * (hourHeight / 60)}px`,
                                height: `${Math.max(16, (endMinutes - startMinutes) * (hourHeight / 60))}px`,
                              }}
                              title={canEdit(booking) ? 'Click to edit' : `Booked by ${booking.booked_by}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEdit(booking);
                              }}
                            >
                              <div className="p-1 overflow-hidden h-full">
                                <p className="font-medium truncate">{booking.title}</p>
                                <p className="opacity-80 truncate">{getSLTimeString(start.hour, start.minute)}–{getSLTimeString(end.hour, end.minute)}</p>
                              </div>
                            </div>
                          );
                        });
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Month View */}
              {viewMode === 'month' && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  {/* Month grid */}
                  <div className="grid grid-cols-7 gap-px bg-gray-200">
                    {/* Day headers */}
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                      <div key={day} className="bg-gray-50 px-2 py-2 text-center">
                        <span className="text-xs font-semibold text-gray-500">{day}</span>
                      </div>
                    ))}

                    {/* Calendar days */}
                    {monthDays.map((date, idx) => {
                      const dateStr = toSLDate(date);
                      const isCurrentMonth = date.getMonth() === viewMonth.month;
                      const isToday = dateStr === today;
                      const dayBookings = roomBookings.filter((b) => isSameDay(b.start_time, dateStr));
                      const hasCurrent = dayBookings.some((b) => isNow(b.start_time, b.end_time));

                      return (
                        <div
                          key={idx}
                          className={`bg-white min-h-[80px] p-1 cursor-pointer hover:bg-gray-50 transition ${
                            !isCurrentMonth ? 'bg-gray-50' : ''
                          } ${isToday ? 'ring-inset ring-2 ring-[#00AEEF]' : ''}`}
                          onClick={() => {
                            setSelectedDate(dateStr);
                            setViewMode('day');
                          }}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className={`text-sm font-medium ${
                              isToday
                                ? 'bg-[#00AEEF] text-white w-6 h-6 rounded-full flex items-center justify-center'
                                : isCurrentMonth
                                  ? 'text-gray-800'
                                  : 'text-gray-400'
                            }`}>
                              {date.getDate()}
                            </span>
                            {dayBookings.length > 0 && (
                              <span className="text-[10px] text-gray-400">{dayBookings.length}</span>
                            )}
                          </div>
                          <div className="space-y-0.5">
                            {dayBookings.slice(0, 3).map((booking) => {
                              const isActive = isNow(booking.start_time, booking.end_time);
                              return (
                                <div
                                  key={booking.id}
                                  className={`text-[10px] px-1 py-0.5 rounded truncate ${
                                    isActive
                                      ? 'bg-red-500 text-white font-medium'
                                      : 'bg-[#00AEEF]/20 text-[#00AEEF]'
                                  }`}
                                >
                                  {booking.title}
                                </div>
                              );
                            })}
                            {dayBookings.length > 3 && (
                              <div className="text-[10px] text-gray-400 px-1">
                                +{dayBookings.length - 3} more
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* List View */}
              {viewMode === 'list' && (
                <>
                  {/* Today's bookings */}
                  <BookingSection
                    title="Today"
                    bookings={todayBookings}
                    user={user}
                    onCancel={handleCancel}
                    onEdit={openEdit}
                    emptyMessage="No bookings for today."
                  />

                  {/* Upcoming bookings */}
                  {upcomingBookings.length > 0 && (
                    <BookingSection
                      title="Upcoming"
                      bookings={upcomingBookings}
                      user={user}
                      onCancel={handleCancel}
                      onEdit={openEdit}
                      emptyMessage=""
                    />
                  )}

                  {/* Past bookings */}
                  {(() => {
                    const past = roomBookings.filter(
                      (b) => !isUpcoming(b.start_time) && !isNow(b.start_time, b.end_time) && !isSameDay(b.start_time, today)
                    );
                    return past.length > 0 ? (
                      <BookingSection
                        title="Past"
                        bookings={past.slice(-10).reverse()}
                        user={user}
                        onCancel={handleCancel}
                        onEdit={openEdit}
                        faded
                        emptyMessage=""
                      />
                    ) : null;
                  })()}
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400">
              <Calendar className="w-10 h-10 mb-3 opacity-40" />
              <p>Select a room to view bookings.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

interface BookingSectionProps {
  title: string;
  bookings: Booking[];
  user: AuthUser;
  onCancel: (id: string) => void;
  onEdit: (b: Booking) => void;
  emptyMessage: string;
  faded?: boolean;
}

function BookingSection({ title, bookings, user, onCancel, onEdit, emptyMessage, faded }: BookingSectionProps) {
  if (bookings.length === 0 && !emptyMessage) return null;

  return (
    <div className={`bg-white rounded-xl border border-gray-200 overflow-hidden ${faded ? 'opacity-60' : ''}`}>
      <div className="px-5 py-3 border-b border-gray-100">
        <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{title}</h2>
      </div>
      {bookings.length === 0 ? (
        <p className="px-5 py-6 text-sm text-gray-400">{emptyMessage}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {bookings.map((b) => {
            const active = isNow(b.start_time, b.end_time);
            const canCancel = b.booked_by === user.username || user.role === 'admin';
            return (
              <li
                key={b.id}
                className={`flex items-start justify-between gap-4 px-5 py-4 ${active ? 'bg-red-50' : ''}`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${active ? 'bg-red-400' : 'bg-sky-300'}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{b.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatDate(b.start_time)} &middot; {formatTime(b.start_time)} – {formatTime(b.end_time)}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">Booked by {b.booked_by}</p>
                  </div>
                </div>
                {canCancel && (
                  <div className="shrink-0 flex items-center gap-1">
                  <button
                    onClick={() => onEdit(b)}
                    className="p-1.5 text-gray-400 hover:text-[#00AEEF] hover:bg-sky-50 rounded-lg transition"
                    title="Edit booking"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onCancel(b.id)}
                    className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                    title="Cancel booking"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
