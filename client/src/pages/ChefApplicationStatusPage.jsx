import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ChefApplicationStatusPage() {
  const { user, loading: authLoading, isAuthenticated, isChef, refreshUser } = useAuth();
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');

  const checkStatus = useCallback(async () => {
    try {
      await refreshUser();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not check your application status. Please try again.');
    } finally {
      setChecking(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;

    let active = true;
    refreshUser()
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || 'Could not check your application status. Please try again.');
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => { active = false; };
  }, [isAuthenticated, refreshUser]);

  if (authLoading) return <p className="py-12 text-center">Loading application status...</p>;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (checking && !user?.chefProfile?.applicationStatus) return <p className="py-12 text-center">Loading application status...</p>;
  if (user?.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (isChef && user?.chefProfile?.applicationStatus !== 'approved') {
    return <Navigate to="/chef/dashboard" replace />;
  }

  const profile = user?.chefProfile || {};
  const status = profile.applicationStatus;

  return (
    <section className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-[#E8DFD1] bg-[#FFFDF9] p-7 text-center shadow-sm sm:p-9">
        {status === 'pending' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><Clock className="h-7 w-7" /></div>
            <h1 className="mt-4 font-serif text-3xl font-bold text-[#2F2924]">Application under review</h1>
            <p className="mt-3 text-sm text-[#6E6259]">Your application{profile.kitchenName ? ` for ${profile.kitchenName}` : ''} is with our admin team. You can continue to browse, order, and manage subscriptions while you wait.</p>
            {profile.appliedAt && <p className="mt-2 text-xs text-[#6E6259]">Submitted {new Date(profile.appliedAt).toLocaleDateString('en-IN')}</p>}
          </>
        )}

        {status === 'approved' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-700"><CheckCircle2 className="h-7 w-7" /></div>
            <h1 className="mt-4 font-serif text-3xl font-bold text-[#2F2924]">You are approved</h1>
            <p className="mt-3 text-sm text-[#6E6259]">Your chef tools are ready. Your account also remains a customer account, so you can keep ordering and subscribing.</p>
          </>
        )}

        {status === 'rejected' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-700"><XCircle className="h-7 w-7" /></div>
            <h1 className="mt-4 font-serif text-3xl font-bold text-[#2F2924]">Application not approved</h1>
            <p className="mt-3 text-sm text-[#6E6259]">You can still use MealMitra as a customer and submit a new chef application.</p>
            {profile.reviewNote && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-700"><span className="font-semibold">Review note: </span>{profile.reviewNote}</div>}
          </>
        )}

        {!status && (
          <>
            <h1 className="font-serif text-3xl font-bold text-[#2F2924]">No chef application yet</h1>
            <p className="mt-3 text-sm text-[#6E6259]">Apply using this account to add chef capabilities while keeping customer access.</p>
          </>
        )}

        {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {location.state?.message && <div className="mt-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{location.state.message}</div>}

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {status === 'pending' && (
            <button type="button" onClick={() => { setError(''); setChecking(true); checkStatus(); }} disabled={checking} className="inline-flex items-center justify-center gap-2 rounded-full border border-[#6F4E37] px-6 py-2.5 text-sm font-semibold text-[#6F4E37] hover:bg-[#F7F3EC] disabled:opacity-60">
              <RefreshCw className="h-4 w-4" />{checking ? 'Checking...' : 'Check status'}
            </button>
          )}
          {status === 'approved' && <Link to="/chef/dashboard" className="rounded-full bg-[#6F4E37] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#583C29]">Open chef dashboard</Link>}
          {(status === 'rejected' || !status) && <Link to="/chef/apply" className="rounded-full bg-[#6F4E37] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#583C29]">{status === 'rejected' ? 'Apply again' : 'Start application'}</Link>}
          <Link to="/meals" className="rounded-full border border-[#6F4E37] px-6 py-2.5 text-sm font-semibold text-[#6F4E37] hover:bg-[#F7F3EC]">Explore meals</Link>
        </div>
      </div>
    </section>
  );
}
