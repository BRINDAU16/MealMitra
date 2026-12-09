import { useEffect, useState } from 'react';
import api from '../services/api';

const formatDate = (date) =>
  date ? new Date(date).toLocaleDateString('en-IN') : '-';

const statusClasses = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

export default function ChefApplicationsPanel({ onApplicationReviewed }) {
  const [applications, setApplications] = useState([]);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [reloadCount, setReloadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const loadApplications = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await api.get('/admin/chef-applications', {
          params: { status: statusFilter },
        });
        if (active) setApplications(response.data.applications || []);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Could not load chef applications.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadApplications();
    return () => { active = false; };
  }, [statusFilter, reloadCount]);

  const handleApprove = async (application) => {
    if (!window.confirm(`Approve ${application.name} as a chef?`)) return;

    setError('');
    setMessage('');
    try {
      setBusyId(application._id);
      const response = await api.patch(
        `/admin/chef-applications/${application._id}/approve`,
        {}
      );
      setMessage(response.data.message || `${application.name} was approved.`);
      setReloadCount((count) => count + 1);
      onApplicationReviewed?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not approve this application.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (application) => {
    if (rejectNote.trim().length < 3) {
      setError('Please provide a rejection reason of at least 3 characters.');
      return;
    }

    setError('');
    setMessage('');
    try {
      setBusyId(application._id);
      const response = await api.patch(
        `/admin/chef-applications/${application._id}/reject`,
        { note: rejectNote.trim() }
      );
      setMessage(response.data.message || `${application.name}'s application was rejected.`);
      setRejectingId(null);
      setRejectNote('');
      setReloadCount((count) => count + 1);
      onApplicationReviewed?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reject this application.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mt-6 rounded-xl border border-[#E8DFD1] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Chef applications</h2>
          <p className="mt-1 text-sm text-gray-500">Review kitchen details and decide whether to approve chef access.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-[#51463E]">
          Application status
          <select
            value={statusFilter}
            onChange={(event) => { setStatusFilter(event.target.value); setMessage(''); }}
            className="rounded-lg border border-[#E8DFD1] bg-white px-3 py-2"
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="all">All</option>
          </select>
        </label>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</p>}

      {loading ? (
        <p className="mt-5 text-sm text-gray-600">Loading applications...</p>
      ) : applications.length === 0 ? (
        <p className="mt-5 rounded-lg bg-[#F7F3EC] p-4 text-sm text-gray-600">No applications found for this status.</p>
      ) : (
        <div className="mt-5 space-y-4">
          {applications.map((application) => {
            const profile = application.chefProfile || {};
            const status = profile.applicationStatus || 'pending';
            const isBusy = busyId === application._id;
            const isInactive = application.isActive === false;

            return (
              <article key={application._id} className="rounded-xl border border-[#EFE8DC] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-lg font-bold text-[#2F2924]">{profile.kitchenName || 'Kitchen application'}</h3>
                    <p className="mt-1 text-sm text-[#6E6259]">{application.name} · {application.email} · {application.phone || 'No phone on file'}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusClasses[status] || 'bg-gray-100 text-gray-700'}`}>
                    {status}
                  </span>
                </div>

                <p className="mt-3 text-sm text-[#2F2924]">{profile.bio}</p>
                <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-gray-500">FSSAI licence</dt><dd className="font-medium text-[#2F2924]">{profile.fssaiLicence || '-'}</dd></div>
                  <div><dt className="text-gray-500">Applied</dt><dd className="font-medium text-[#2F2924]">{formatDate(profile.appliedAt || application.createdAt)}</dd></div>
                  <div><dt className="text-gray-500">Cuisines</dt><dd className="font-medium text-[#2F2924]">{profile.cuisineSpecialties?.join(', ') || '-'}</dd></div>
                  <div><dt className="text-gray-500">Service areas</dt><dd className="font-medium text-[#2F2924]">{profile.serviceAreas?.join(', ') || '-'}</dd></div>
                </dl>

                {isInactive && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This customer account is inactive. Reactivate it before reviewing the application.</p>}
                {status === 'rejected' && profile.reviewNote && <p className="mt-4 text-sm text-red-700"><span className="font-semibold">Previous review note: </span>{profile.reviewNote}</p>}

                {status === 'pending' && !isInactive && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => handleApprove(application)} disabled={isBusy} className="rounded-lg bg-[#6F4E37] px-4 py-2 text-sm font-semibold text-white hover:bg-[#583C29] disabled:opacity-60">
                      {isBusy ? 'Saving...' : 'Approve application'}
                    </button>
                    {rejectingId !== application._id && (
                      <button type="button" onClick={() => { setRejectingId(application._id); setRejectNote(''); setError(''); }} disabled={isBusy} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
                        Reject
                      </button>
                    )}
                  </div>
                )}

                {status === 'pending' && rejectingId === application._id && (
                  <div className="mt-4">
                    <label htmlFor={`reject-note-${application._id}`} className="mb-1.5 block text-sm font-medium">Reason for rejection (shown to the applicant)</label>
                    <textarea id={`reject-note-${application._id}`} value={rejectNote} onChange={(event) => setRejectNote(event.target.value)} rows={3} maxLength={300} className="w-full rounded-xl border border-[#E8DFD1] bg-white px-3 py-2 text-sm outline-none focus:border-[#6F4E37]" placeholder="Explain what needs to be addressed" />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => handleReject(application)} disabled={isBusy || rejectNote.trim().length < 3} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                        {isBusy ? 'Saving...' : 'Confirm rejection'}
                      </button>
                      <button type="button" onClick={() => { setRejectingId(null); setRejectNote(''); }} className="rounded-lg border border-[#E8DFD1] px-4 py-2 text-sm font-semibold text-[#2F2924] hover:bg-[#F7F3EC]">Cancel</button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
