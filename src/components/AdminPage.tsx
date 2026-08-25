import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import type { AuthUser, AppUser, Booking, Room } from '../types';
import {
  ArrowLeft, Plus, Trash2, UserPlus, Users, DoorOpen,
  CheckCircle, AlertCircle, Eye, EyeOff, KeyRound, X,
  BarChart3, CalendarDays, Clock3, Download, RefreshCw, Search
} from 'lucide-react';

interface Props {
  user: AuthUser;
  onBack: () => void;
}

type Tab = 'rooms' | 'users' | 'reports';
type Toast = { id: number; type: 'success' | 'error'; message: string };
type BookingStatus = 'all' | 'upcoming' | 'in-progress' | 'completed';

const TZ = 'Asia/Colombo';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: TZ,
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: TZ,
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

function toLocalDate(value: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: TZ,
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getBookingStatus(booking: Booking): Exclude<BookingStatus, 'all'> {
  const now = Date.now();
  if (new Date(booking.start_time).getTime() > now) return 'upcoming';
  if (new Date(booking.end_time).getTime() < now) return 'completed';
  return 'in-progress';
}

function formatDuration(start: string, end: string) {
  const minutes = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  if (remainingMinutes === 0) return `${hours}h`;
  return `${hours}h ${remainingMinutes}m`;
}

function escapeCsv(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export default function AdminPage({ user: adminUser, onBack }: Props) {
  const [tab, setTab] = useState<Tab>('rooms');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const [reportSearch, setReportSearch] = useState('');
  const [reportRoom, setReportRoom] = useState('all');
  const [reportStatus, setReportStatus] = useState<BookingStatus>('all');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');

  const [newRoomName, setNewRoomName] = useState('');
  const [addingRoom, setAddingRoom] = useState(false);

  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'user' as 'admin' | 'user' });
  const [showPass, setShowPass] = useState(false);
  const [addingUser, setAddingUser] = useState(false);

  const [resetingUser, setResetingUser] = useState<AppUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetingPassword, setResetingPassword] = useState(false);

  const toast = (type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  };

  const fetchRooms = useCallback(async () => {
    const { data, error } = await supabase.from('rooms').select('*').order('name');
    if (error) { toast('error', 'Failed to load rooms.'); return; }
    setRooms((data ?? []) as Room[]);
  }, []);

  const fetchUsers = useCallback(async () => {
    const { data, error } = await supabase.from('app_users').select('*').order('username');
    if (error) { toast('error', 'Failed to load users.'); return; }
    setUsers((data ?? []) as AppUser[]);
  }, []);

  const fetchBookings = useCallback(async () => {
    setLoadingBookings(true);
    const { data, error } = await supabase
      .from('bookings')
      .select('*, rooms(name)')
      .order('start_time', { ascending: false });
    setLoadingBookings(false);
    if (error) { toast('error', 'Failed to load booking report.'); return; }
    setBookings((data ?? []) as Booking[]);
  }, []);

  useEffect(() => { fetchRooms(); fetchUsers(); fetchBookings(); }, [fetchRooms, fetchUsers, fetchBookings]);

  const filteredBookings = useMemo(() => {
    const search = reportSearch.trim().toLowerCase();
    return bookings.filter((booking) => {
      const bookingDate = toLocalDate(booking.start_time);
      const matchesSearch = !search || [
        booking.title,
        booking.booked_by,
        booking.rooms?.name ?? '',
        booking.id,
      ].some((value) => value.toLowerCase().includes(search));
      const matchesRoom = reportRoom === 'all' || booking.room_id === reportRoom;
      const matchesStatus = reportStatus === 'all' || getBookingStatus(booking) === reportStatus;
      const matchesFrom = !reportFrom || bookingDate >= reportFrom;
      const matchesTo = !reportTo || bookingDate <= reportTo;
      return matchesSearch && matchesRoom && matchesStatus && matchesFrom && matchesTo;
    });
  }, [bookings, reportFrom, reportRoom, reportSearch, reportStatus, reportTo]);

  const reportSummary = useMemo(() => ({
    total: bookings.length,
    today: bookings.filter((booking) => toLocalDate(booking.start_time) === toLocalDate(new Date().toISOString())).length,
    upcoming: bookings.filter((booking) => getBookingStatus(booking) === 'upcoming').length,
    completed: bookings.filter((booking) => getBookingStatus(booking) === 'completed').length,
  }), [bookings]);

  const exportReport = () => {
    if (filteredBookings.length === 0) {
      toast('error', 'There are no booking records to export.');
      return;
    }
    const rows = filteredBookings.map((booking) => [
      booking.id,
      booking.title,
      booking.rooms?.name ?? 'Unknown room',
      formatDate(booking.start_time),
      formatTime(booking.start_time),
      formatTime(booking.end_time),
      formatDuration(booking.start_time, booking.end_time),
      booking.booked_by,
      getBookingStatus(booking),
      formatDateTime(booking.created_at),
    ]);
    const csv = [
      ['Booking ID', 'Meeting', 'Room', 'Date', 'Start Time', 'End Time', 'Duration', 'Booked By', 'Status', 'Created At'],
      ...rows,
    ].map((row) => row.map((value) => escapeCsv(String(value))).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `booking-report-${toLocalDate(new Date().toISOString())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) { toast('error', 'Enter a room name.'); return; }
    setAddingRoom(true);
    const { error } = await supabase.from('rooms').insert({ name: newRoomName.trim() });
    setAddingRoom(false);
    if (error) {
      toast('error', error.message.includes('unique') ? 'Room already exists.' : 'Failed to add room.');
      return;
    }
    toast('success', `"${newRoomName.trim()}" added.`);
    setNewRoomName('');
    fetchRooms();
  };

  const handleDeleteRoom = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"? All its bookings will also be deleted.`)) return;
    const { error } = await supabase.from('rooms').delete().eq('id', id);
    if (error) { toast('error', 'Failed to delete room.'); return; }
    toast('success', `"${name}" deleted.`);
    fetchRooms();
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.username.trim() || !newUser.password.trim()) {
      toast('error', 'Username and password are required.');
      return;
    }
    setAddingUser(true);
    const { error } = await supabase.from('app_users').insert({
      username: newUser.username.trim(),
      password: newUser.password,
      role: newUser.role,
    });
    setAddingUser(false);
    if (error) {
      toast('error', error.message.includes('unique') ? 'Username already exists.' : 'Failed to add user.');
      return;
    }
    toast('success', `User "${newUser.username.trim()}" created.`);
    setNewUser({ username: '', password: '', role: 'user' });
    fetchUsers();
  };

  const handleDeleteUser = async (id: string, username: string) => {
    if (username === adminUser.username) { toast('error', "You can't delete your own account."); return; }
    if (!confirm(`Delete user "${username}"?`)) return;
    const { error } = await supabase.from('app_users').delete().eq('id', id);
    if (error) { toast('error', 'Failed to delete user.'); return; }
    toast('success', `User "${username}" deleted.`);
    fetchUsers();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword.trim()) {
      toast('error', 'Please enter a new password.');
      return;
    }
    if (newPassword.length < 4) {
      toast('error', 'Password must be at least 4 characters.');
      return;
    }
    setResetingPassword(true);
    const { error } = await supabase
      .from('app_users')
      .update({ password: newPassword })
      .eq('id', resetingUser!.id);
    setResetingPassword(false);
    if (error) {
      toast('error', 'Failed to reset password.');
      return;
    }
    toast('success', `Password updated for "${resetingUser!.username}".`);
    setResetingUser(null);
    setNewPassword('');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Toasts */}
      <div className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium pointer-events-auto ${
              t.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            {t.type === 'success'
              ? <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
              : <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />}
            {t.message}
          </div>
        ))}
      </div>

      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Bookings
          </button>
          <span className="text-gray-300">|</span>
          <div className="flex items-center gap-2">
            <img src="/slim.png" alt="SLIM" className="h-6 object-contain" />
            <span className="text-sm font-semibold text-gray-700">Admin Panel</span>
          </div>
        </div>
      </header>

      {/* Password Reset Modal */}
      {resetingUser && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#00AEEF]" />
                Reset Password
              </h2>
              <button
                onClick={() => { setResetingUser(null); setNewPassword(''); }}
                className="p-1 hover:bg-gray-100 rounded-lg transition"
              >
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-5 space-y-4">
              <p className="text-sm text-gray-600">
                Enter a new password for <span className="font-semibold">{resetingUser.username}</span>.
              </p>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full pr-9 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setResetingUser(null); setNewPassword(''); }}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetingPassword}
                  className="px-4 py-2 bg-[#00AEEF] hover:bg-[#0098D4] text-white text-sm font-semibold rounded-lg transition disabled:opacity-60"
                >
                  {resetingPassword ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Tabs */}
        <div className="flex gap-1 bg-white rounded-xl border border-gray-200 p-1 w-fit">
          {([['rooms', DoorOpen, 'Rooms'], ['users', Users, 'Users'], ['reports', BarChart3, 'Reports']] as const).map(([key, Icon, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition ${
                tab === key
                  ? 'bg-[#00AEEF] text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Rooms tab */}
        {tab === 'rooms' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#00AEEF]" /> Add New Room
              </h2>
              <form onSubmit={handleAddRoom} className="flex gap-3">
                <input
                  type="text"
                  placeholder="e.g. Conference Room A"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                />
                <button
                  type="submit"
                  disabled={addingRoom}
                  className="px-4 py-2 bg-[#00AEEF] hover:bg-[#0098D4] text-white text-sm font-semibold rounded-lg transition disabled:opacity-60"
                >
                  {addingRoom ? 'Adding...' : 'Add Room'}
                </button>
              </form>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100">
                <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  All Rooms ({rooms.length})
                </h2>
              </div>
              {rooms.length === 0 ? (
                <p className="px-5 py-8 text-sm text-gray-400 text-center">No rooms yet.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {rooms.map((room) => (
                    <li key={room.id} className="flex items-center justify-between px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <DoorOpen className="w-4 h-4 text-gray-400" />
                        <span className="text-sm font-medium text-gray-800">{room.name}</span>
                      </div>
                      <button
                        onClick={() => handleDeleteRoom(room.id, room.name)}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                        title="Delete room"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Users tab */}
        {tab === 'users' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h2 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#00AEEF]" /> Add New User
              </h2>
              <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Username</label>
                  <input
                    type="text"
                    placeholder="username"
                    value={newUser.username}
                    onChange={(e) => setNewUser((u) => ({ ...u, username: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      placeholder="password"
                      value={newUser.password}
                      onChange={(e) => setNewUser((u) => ({ ...u, password: e.target.value }))}
                      className="w-full pr-9 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Role</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value as 'admin' | 'user' }))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00AEEF] focus:border-transparent bg-white"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={addingUser}
                    className="w-full px-4 py-2 bg-[#00AEEF] hover:bg-[#0098D4] text-white text-sm font-semibold rounded-lg transition disabled:opacity-60"
                  >
                    {addingUser ? 'Creating...' : 'Create User'}
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-gray-100">
                <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  All Users ({users.length})
                </h2>
              </div>
              {users.length === 0 ? (
                <p className="px-5 py-8 text-sm text-gray-400 text-center">No users.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {users.map((u) => (
                    <li key={u.id} className="flex items-center justify-between px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-sky-100 flex items-center justify-center">
                          <span className="text-xs font-bold text-[#00AEEF] uppercase">
                            {u.username[0]}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            {u.username}
                            {u.username === adminUser.username && (
                              <span className="ml-1.5 text-xs text-gray-400">(you)</span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500 capitalize">{u.role}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded ${
                            u.role === 'admin'
                              ? 'bg-[#00AEEF]/10 text-[#00AEEF]'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {u.role}
                        </span>
                        <button
                          onClick={() => setResetingUser(u)}
                          className="p-1.5 text-gray-400 hover:text-[#00AEEF] hover:bg-sky-50 rounded-lg transition"
                          title="Reset password"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        {u.username !== adminUser.username && (
                          <button
                            onClick={() => handleDeleteUser(u.id, u.username)}
                            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                            title="Delete user"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Reports tab */}
        {tab === 'reports' && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0089bd]">Booking archive</p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">All booking details</h1>
                <p className="mt-1 text-sm text-slate-500">Review every room reservation in Sri Lanka time and export the current view.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={fetchBookings}
                  disabled={loadingBookings}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingBookings ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={exportReport}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00AEEF] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0098D4]"
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {([
                ['Total bookings', reportSummary.total, BarChart3, 'text-slate-700', 'bg-slate-100'],
                ['Today', reportSummary.today, CalendarDays, 'text-sky-700', 'bg-sky-100'],
                ['Upcoming', reportSummary.upcoming, Clock3, 'text-amber-700', 'bg-amber-100'],
                ['Completed', reportSummary.completed, CheckCircle, 'text-emerald-700', 'bg-emerald-100'],
              ] as const).map(([label, value, Icon, iconColor, iconBackground]) => (
                <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-lg ${iconBackground}`}>
                    <Icon className={`h-4 w-4 ${iconColor}`} />
                  </div>
                  <p className="text-2xl font-bold tabular-nums text-slate-900">{value}</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">{label}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(240px,1.6fr)_1fr_1fr_1fr_1fr]">
                <label className="relative block">
                  <span className="sr-only">Search bookings</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={reportSearch}
                    onChange={(event) => setReportSearch(event.target.value)}
                    placeholder="Search meeting, user, room or ID"
                    className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#00AEEF] focus:ring-2 focus:ring-sky-100"
                  />
                </label>
                <select
                  value={reportRoom}
                  onChange={(event) => setReportRoom(event.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-[#00AEEF] focus:ring-2 focus:ring-sky-100"
                >
                  <option value="all">All rooms</option>
                  {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                </select>
                <select
                  value={reportStatus}
                  onChange={(event) => setReportStatus(event.target.value as BookingStatus)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-[#00AEEF] focus:ring-2 focus:ring-sky-100"
                >
                  <option value="all">All statuses</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="in-progress">In progress</option>
                  <option value="completed">Completed</option>
                </select>
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-[#00AEEF] focus-within:ring-2 focus-within:ring-sky-100">
                  <span className="text-xs font-medium text-slate-400">From</span>
                  <input type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} className="min-w-0 flex-1 text-sm text-slate-700 outline-none" />
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-[#00AEEF] focus-within:ring-2 focus-within:ring-sky-100">
                  <span className="text-xs font-medium text-slate-400">To</span>
                  <input type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} className="min-w-0 flex-1 text-sm text-slate-700 outline-none" />
                </label>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Showing {filteredBookings.length} of {bookings.length} bookings
                </p>
                {(reportSearch || reportRoom !== 'all' || reportStatus !== 'all' || reportFrom || reportTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setReportSearch('');
                      setReportRoom('all');
                      setReportStatus('all');
                      setReportFrom('');
                      setReportTo('');
                    }}
                    className="text-xs font-semibold text-[#0089bd] hover:text-[#006f99]"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {loadingBookings ? (
                <div className="space-y-3 p-5">
                  {[1, 2, 3, 4].map((item) => <div key={item} className="h-14 animate-pulse rounded-lg bg-slate-100" />)}
                </div>
              ) : filteredBookings.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <CalendarDays className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">No booking records found</p>
                  <p className="mt-1 text-xs text-slate-400">Adjust the filters or create a booking from the dashboard.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-[1120px] w-full text-left">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Meeting</th>
                        <th className="px-4 py-3">Room</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Time</th>
                        <th className="px-4 py-3">Duration</th>
                        <th className="px-4 py-3">Booked by</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Created</th>
                        <th className="px-5 py-3">Booking ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBookings.map((booking) => {
                        const status = getBookingStatus(booking);
                        const statusStyle = status === 'upcoming'
                          ? 'bg-amber-50 text-amber-700 ring-amber-600/20'
                          : status === 'in-progress'
                            ? 'bg-sky-50 text-sky-700 ring-sky-600/20'
                            : 'bg-emerald-50 text-emerald-700 ring-emerald-600/20';
                        return (
                          <tr key={booking.id} className="text-sm text-slate-600 transition hover:bg-sky-50/40">
                            <td className="max-w-[260px] px-5 py-4">
                              <p className="truncate font-semibold text-slate-900" title={booking.title}>{booking.title}</p>
                            </td>
                            <td className="px-4 py-4 font-medium text-slate-700">{booking.rooms?.name ?? 'Unknown room'}</td>
                            <td className="whitespace-nowrap px-4 py-4">{formatDate(booking.start_time)}</td>
                            <td className="whitespace-nowrap px-4 py-4 tabular-nums">{formatTime(booking.start_time)} – {formatTime(booking.end_time)}</td>
                            <td className="whitespace-nowrap px-4 py-4 tabular-nums">{formatDuration(booking.start_time, booking.end_time)}</td>
                            <td className="px-4 py-4 font-medium text-slate-700">{booking.booked_by}</td>
                            <td className="px-4 py-4">
                              <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ring-inset ${statusStyle}`}>
                                {status.replace('-', ' ')}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{formatDateTime(booking.created_at)}</td>
                            <td className="px-5 py-4 font-mono text-[11px] text-slate-400" title={booking.id}>{booking.id.slice(0, 8)}…</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
