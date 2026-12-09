import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ChefHat } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const CUISINES = [
  'South Indian', 'North Indian', 'Maharashtrian', 'Bengali', 'Gujarati',
  'Punjabi', 'Rajasthani', 'Kerala', 'Goan', 'Hyderabadi',
  'Continental', 'Chinese', 'Other',
];

const inputClass =
  'w-full rounded-xl border border-[#E8DFD1] bg-white px-3 py-3 text-sm outline-none focus:border-[#6F4E37]';

export default function ChefApplicationPage() {
  const { user, loading: authLoading, isAuthenticated, isChef, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formData, setFormData] = useState({
    kitchenName: '',
    description: '',
    fssaiLicence: '',
    serviceAreas: '',
  });
  const [cuisines, setCuisines] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const status = user?.chefProfile?.applicationStatus;

  if (authLoading) return <p className="py-12 text-center">Loading...</p>;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (isChef) return <Navigate to="/chef/dashboard" replace />;
  if (status === 'pending') return <Navigate to="/chef/application" replace />;
  if (user?.role !== 'customer') return <Navigate to="/" replace />;

  const handleChange = (event) => {
    setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const toggleCuisine = (cuisine) => {
    setCuisines((current) =>
      current.includes(cuisine)
        ? current.filter((item) => item !== cuisine)
        : [...current, cuisine]
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const kitchenName = formData.kitchenName.trim();
    const description = formData.description.trim();
    const fssaiLicence = formData.fssaiLicence.trim();
    const serviceAreas = formData.serviceAreas.split(/[\s,]+/).filter(Boolean);

    if (kitchenName.length < 2 || kitchenName.length > 100) {
      setError('Kitchen name must be between 2 and 100 characters.');
      return;
    }
    if (description.length < 10 || description.length > 500) {
      setError('Kitchen description must be between 10 and 500 characters.');
      return;
    }
    if (!/^\d{14}$/.test(fssaiLicence)) {
      setError('FSSAI licence must be a 14-digit number.');
      return;
    }
    if (cuisines.length < 1 || cuisines.length > 5) {
      setError('Please choose 1 to 5 cuisine specialties.');
      return;
    }
    if (
      serviceAreas.length < 1 ||
      serviceAreas.length > 10 ||
      !serviceAreas.every((area) => /^\d{6}$/.test(area))
    ) {
      setError('Enter 1 to 10 service area pincodes with 6 digits each.');
      return;
    }

    try {
      setSubmitting(true);
      const response = await api.post('/chef-applications/apply', {
        kitchenName,
        description,
        fssaiLicence,
        cuisineSpecialties: cuisines,
        serviceAreas,
      });

      try {
        await refreshUser();
      } catch {
        // The status page refreshes the profile again when it loads.
      }

      navigate('/chef/application', {
        replace: true,
        state: { message: response.data.message },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit your application. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-[#E8DFD1] bg-[#FFFDF9] p-7 shadow-sm sm:p-9">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9EFE7] text-[#4F654B]">
            <ChefHat className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-serif text-3xl font-bold text-[#2F2924]">Apply to become a chef</h1>
          <p className="mt-2 text-sm text-[#6E6259]">
            Your application uses your existing MealMitra account. You can keep ordering as a customer while it is reviewed.
          </p>
        </div>

        {status === 'rejected' && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            You can update your details and submit a new application.
          </div>
        )}
        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="kitchenName" className="mb-1.5 block text-sm font-medium">Kitchen / business name</label>
            <input id="kitchenName" name="kitchenName" value={formData.kitchenName} onChange={handleChange} required minLength={2} maxLength={100} className={inputClass} />
          </div>

          <div>
            <label htmlFor="description" className="mb-1.5 block text-sm font-medium">Kitchen description</label>
            <textarea id="description" name="description" value={formData.description} onChange={handleChange} required minLength={10} maxLength={500} rows={4} className={inputClass} placeholder="What do you cook? What makes your food special?" />
            <p className="mt-1 text-xs text-[#6E6259]">{formData.description.length}/500 characters</p>
          </div>

          <div>
            <label htmlFor="fssaiLicence" className="mb-1.5 block text-sm font-medium">FSSAI licence number</label>
            <input id="fssaiLicence" name="fssaiLicence" value={formData.fssaiLicence} onChange={handleChange} required inputMode="numeric" maxLength={14} pattern="[0-9]{14}" className={inputClass} placeholder="14-digit number" />
            <p className="mt-1 text-xs text-[#6E6259]">Visible to administrators reviewing your application.</p>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Cuisine specialties (choose 1 to 5)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {CUISINES.map((cuisine) => (
                <label key={cuisine} className="flex items-center gap-2 rounded-xl border border-[#E8DFD1] bg-white px-3 py-2 text-sm">
                  <input type="checkbox" checked={cuisines.includes(cuisine)} onChange={() => toggleCuisine(cuisine)} />
                  {cuisine}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="serviceAreas" className="mb-1.5 block text-sm font-medium">Service area pincodes</label>
            <input id="serviceAreas" name="serviceAreas" value={formData.serviceAreas} onChange={handleChange} required className={inputClass} placeholder="560001, 560004" />
            <p className="mt-1 text-xs text-[#6E6259]">Enter 1 to 10 six-digit pincodes, separated by commas or spaces.</p>
          </div>

          <button type="submit" disabled={submitting} className="w-full rounded-full bg-[#6F4E37] py-3 text-sm font-semibold text-white transition hover:bg-[#583C29] disabled:opacity-60">
            {submitting ? 'Submitting application...' : status === 'rejected' ? 'Submit new application' : 'Submit application'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[#6E6259]">
          <Link to="/my-orders" className="font-semibold text-[#6F4E37] hover:underline">Continue using MealMitra as a customer</Link>
        </p>
      </div>
    </section>
  );
}
