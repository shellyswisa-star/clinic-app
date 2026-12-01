import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import AdminLogin from './AdminLogin.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import { checkIsAdmin } from '../lib/adminAccess';

export default function AdminPage() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setChecking(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setChecking(false);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setAuthorized(null);
      return undefined;
    }
    let cancelled = false;
    setAuthorized(null);
    checkIsAdmin(supabase).then((ok) => {
      if (!cancelled) setAuthorized(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (checking) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#fcf9f2] flex items-center justify-center text-sm text-[#8c746c]">
        טוענת...
      </div>
    );
  }

  if (!session) {
    return <AdminLogin onLoggedIn={setSession} />;
  }

  if (authorized === null) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#fcf9f2] flex items-center justify-center text-sm text-[#8c746c]">
        בודקים הרשאות...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#fcf9f2] flex items-center justify-center p-6">
        <div data-testid="admin-forbidden" className="max-w-sm text-center space-y-4">
          <h1 className="text-lg font-bold text-[#5c4a45]">אין הרשאת ניהול</h1>
          <p className="text-sm text-[#8c746c]">החשבון המחובר אינו מנהלת. התנתקו והתחברו עם חשבון הניהול.</p>
          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut();
              setSession(null);
            }}
            className="text-sm font-semibold text-[#8c5e47] hover:underline cursor-pointer"
          >
            התנתקות
          </button>
        </div>
      </div>
    );
  }

  return (
    <AdminDashboard
      session={session}
      onLogout={() => setSession(null)}
    />
  );
}
