import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Room, Booking } from '../types';
import { ArrowLeft, Clock, ChevronRight } from 'lucide-react';
import PoweredBy from './PoweredBy';

interface Props {
  onBack: () => void;
}

const TZ = 'Asia/Colombo';

function formatTime(dt: string) {
  return new Date(dt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
}

function formatDate(dt: string) {
  return new Date(dt).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ,
  });
}

function isNow(start: string, end: string) {
  const now = Date.now();
  return new Date(start).getTime() <= now && now <= new Date(end).getTime();
}

function getNextBooking(bookings: Booking[], roomId: string) {
  const now = Date.now();
  return bookings
    .filter((b) => b.room_id === roomId && new Date(b.start_time).getTime() > now)
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())[0];
}

function getCurrentBooking(bookings: Booking[], roomId: string) {
  return bookings.find((b) => b.room_id === roomId && isNow(b.start_time, b.end_time));
}

function LiveClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="text-center">
      <p className="text-7xl font-thin tracking-tight tabular-nums">
        {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ })}
      </p>
      <p className="text-lg opacity-80 mt-2">{formatDate(now.toISOString())}</p>
    </div>
  );
}

export default function TabletDisplay({ onBack }: Props) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    const [{ data: roomData }, { data: bookingData }] = await Promise.all([
      supabase.from('rooms').select('*').order('name'),
      supabase.from('bookings').select('*').order('start_time'),
    ]);
    const roomList = (roomData ?? []) as Room[];
    setRooms(roomList);
    setBookings((bookingData ?? []) as Booking[]);
    if (roomList.length > 0 && !selectedRoomId) {
      setSelectedRoomId(roomList[0].id);
    }
  }, [selectedRoomId]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const room = rooms.find((r) => r.id === selectedRoomId);
  const current = selectedRoomId ? getCurrentBooking(bookings, selectedRoomId) : null;
  const next = selectedRoomId ? getNextBooking(bookings, selectedRoomId) : null;
  const isFree = !current;

  if (rooms.length === 0) {
    return (
      <div className="h-screen bg-gray-900 text-white flex flex-col items-center justify-center gap-4">
        <p className="text-xl opacity-60">No rooms configured.</p>
        <button onClick={onBack} className="text-sm underline opacity-60 hover:opacity-100">Go back</button>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-700 ${isFree ? 'bg-emerald-600' : 'bg-red-600'}`}>
      {/* Back button (subtle) */}
      <div className="absolute top-4 left-4 z-10">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-white/50 hover:text-white/90 text-sm transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
      </div>

      {/* Room selector tabs */}
      {rooms.length > 1 && (
        <div className="absolute top-4 right-4 z-10 flex gap-2">
          {rooms.map((r) => (
            <button
              key={r.id}
              onClick={() => setSelectedRoomId(r.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                r.id === selectedRoomId
                  ? 'bg-white text-gray-800 shadow'
                  : 'bg-white/20 text-white hover:bg-white/30'
              }`}
            >
              {r.name}
            </button>
          ))}
        </div>
      )}

      {/* Main display */}
      <div className="flex-1 flex flex-col items-center justify-center text-white px-8 gap-8">
        {/* Logo */}
        <img src="/SLIM_LOGO.svg" alt="SLIM" className="h-14 object-contain mix-blend-multiply" />

        {/* Room name */}
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-center">
          {room?.name ?? 'Loading...'}
        </h1>

        {/* Status badge */}
        <div className={`flex items-center gap-3 px-8 py-4 rounded-2xl text-2xl font-bold ${
          isFree ? 'bg-white/20' : 'bg-black/20'
        }`}>
          <span className={`w-4 h-4 rounded-full animate-pulse ${isFree ? 'bg-white' : 'bg-white'}`} />
          {isFree ? 'AVAILABLE' : 'IN MEETING'}
        </div>

        {/* Current meeting details */}
        {current && (
          <div className="bg-black/20 rounded-2xl px-8 py-5 text-center max-w-md w-full">
            <p className="text-sm uppercase tracking-widest opacity-80 mb-1">Current Meeting</p>
            <p className="text-2xl font-bold">{current.title}</p>
            <p className="text-base opacity-80 mt-1 flex items-center justify-center gap-2">
              <Clock className="w-4 h-4" />
              {formatTime(current.start_time)} – {formatTime(current.end_time)}
            </p>
            <p className="text-sm opacity-60 mt-1">Booked by {current.booked_by}</p>
          </div>
        )}

        {/* Next meeting */}
        {next && (
          <div className="bg-white/10 rounded-2xl px-6 py-4 text-center max-w-md w-full">
            <p className="text-xs uppercase tracking-widest opacity-60 mb-1">Next Meeting</p>
            <p className="text-lg font-semibold flex items-center justify-center gap-2">
              <ChevronRight className="w-4 h-4" />
              {next.title}
            </p>
            <p className="text-sm opacity-70 mt-1">
              {formatTime(next.start_time)} – {formatTime(next.end_time)}
            </p>
          </div>
        )}

        {/* Clock */}
        <div className="opacity-80 mt-4">
          <LiveClock />
        </div>
      </div>

      {/* Footer */}
      <div className="pb-6 space-y-2 text-center text-white/40 text-xs">
        <p>Sri Lanka Institute of Marketing — Refreshes every 30 seconds</p>
        <PoweredBy inverse />
      </div>
    </div>
  );
}
