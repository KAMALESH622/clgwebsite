import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api.ts';
import type { AuthUser } from './types.ts';
import { ToastContainer, type ToastMessage } from './components/Toast.tsx';
import { AuthPortal } from './components/auth/AuthPortal.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { FacultyDashboard } from './components/faculty/FacultyDashboard.tsx';
import { StudentDashboard } from './components/student/StudentDashboard.tsx';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    apiRequest<{ user: AuthUser }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setBooting(false));
  }, []);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setUser(null);
    addToast('info', 'Signed Out', 'You have been securely logged out.');
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Verifying SMART CAMPUS session...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthPortal onLoginSuccess={setUser} onToast={addToast} />
      ) : user.role === 'admin' ? (
        <AdminDashboard user={user} onLogout={handleLogout} onToast={addToast} />
      ) : user.role === 'faculty' ? (
        <FacultyDashboard user={user} onLogout={handleLogout} onToast={addToast} />
      ) : (
        <StudentDashboard user={user} onLogout={handleLogout} onToast={addToast} />
      )}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
