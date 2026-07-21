export interface AppUser {
  id: string;
  username: string;
  password: string;
  role: 'admin' | 'user' | 'tablet';
  created_at: string;
}

export interface Room {
  id: string;
  name: string;
  created_at: string;
}

export interface Booking {
  id: string;
  room_id: string;
  title: string;
  start_time: string;
  end_time: string;
  booked_by: string;
  created_at: string;
  rooms?: { name: string };
}

export type AuthUser = Pick<AppUser, 'id' | 'username' | 'role'>;
