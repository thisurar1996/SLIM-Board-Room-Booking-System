import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { AuthUser, AppUser, Room } from '../types';
import {
  ArrowLeft, Plus, Trash2, UserPlus, Users, DoorOpen,
  CheckCircle, AlertCircle, Eye, EyeOff, KeyRound, X
} from 'lucide-react';
import PoweredBy from './PoweredBy';

interface Props {
  user: AuthUser;
  onBack: () => void;
}

type Tab = 'rooms' | 'users';
type Toast = { id: number; type: 'success' | 'error'; message: string };

export default function AdminPage({ user: adminUser, onBack }: Props) {
  const [tab, setTab] = useState<Tab>('rooms');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);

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

  useEffect(() => { fetchRooms(); fetchUsers(); }, [fetchRooms, fetchUsers]);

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
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Bookings
          </button>
          <span className="text-gray-300">|</span>
          <div className="flex items-center gap-2">
            <img src="/SLIM_LOGO.svg" alt="SLIM" className="h-6 object-contain" />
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

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Tabs */}
        <div className="flex gap-1 bg-white rounded-xl border border-gray-200 p-1 w-fit">
          {([['rooms', DoorOpen, 'Rooms'], ['users', Users, 'Users']] as const).map(([key, Icon, label]) => (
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
      </div>
      <PoweredBy className="pb-5" />
    </div>
  );
}
