import { useState } from 'react';
import type { AuthUser } from './types';
import LoginPage from './components/LoginPage';
import DashboardPage from './components/DashboardPage';
import AdminPage from './components/AdminPage';
import TabletDisplay from './components/TabletDisplay';

type View = 'dashboard' | 'admin' | 'tablet';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [view, setView] = useState<View>('dashboard');

  const handleLogin = (u: AuthUser) => {
    setUser(u);
    // Tablet users go directly to tablet display
    setView(u.role === 'tablet' ? 'tablet' : 'dashboard');
  };

  const handleLogout = () => {
    setUser(null);
    setView('dashboard');
  };

  if (!user) return <LoginPage onLogin={handleLogin} />;

  // Tablet users can only see tablet display
  if (user.role === 'tablet') {
    return <TabletDisplay onBack={handleLogout} />;
  }

  if (view === 'tablet') {
    return <TabletDisplay onBack={() => setView('dashboard')} />;
  }

  if (view === 'admin' && user.role === 'admin') {
    return <AdminPage user={user} onBack={() => setView('dashboard')} />;
  }

  return (
    <DashboardPage
      user={user}
      onLogout={handleLogout}
      onAdmin={() => setView('admin')}
      onTablet={() => setView('tablet')}
    />
  );
}
