
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { hasChefAccess } from '../utils/auth';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const successMessage = location.state?.message;

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      setLoading(true);

      const data = await login({
        email: formData.email,
        password: formData.password,
      });

      const { user } = data;
      const redirectTo =
        user.role === 'admin'
          ? '/admin/dashboard'
          : hasChefAccess(user)
            ? '/chef/dashboard'
            : ['pending', 'rejected'].includes(user.chefProfile?.applicationStatus)
              ? '/chef/application'
              : location.state?.from || '/';

      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message || 'Login failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-lg px-4 py-12 sm:px-6">
      <div className="rounded-3xl border border-[#E8DFD1] bg-[#FFFDF9] p-7 shadow-sm sm:p-9">

        <div className="mb-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E9EFE7] text-[#4F654B]">
            <LogIn className="h-7 w-7" />
          </div>

          <h1 className="mt-4 font-serif text-3xl font-bold text-[#2F2924]">
            Welcome Back!
          </h1>

          <p className="mt-2 text-sm text-[#6E6259]">
            Sign in to enjoy homemade meals.
          </p>
        </div>

        {successMessage && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {successMessage}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Email Address
            </label>

            <div className="flex items-center rounded-xl border border-[#E8DFD1] bg-white px-3">
              <Mail className="h-4 w-4 text-[#7A9275]" />

              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="you@example.com"
                required
                className="w-full bg-transparent px-3 py-3 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Password
            </label>

            <div className="flex items-center rounded-xl border border-[#E8DFD1] bg-white px-3">
              <Lock className="h-4 w-4 text-[#7A9275]" />

              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                required
                className="w-full bg-transparent px-3 py-3 text-sm outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#6F4E37] py-3 text-sm font-semibold text-white transition hover:bg-[#583C29] disabled:opacity-60"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>

        </form>

        <p className="mt-6 text-center text-sm text-[#6E6259]">
          Don't have an account?{' '}
          <Link
            to="/register"
            className="font-semibold text-[#6F4E37] hover:underline"
          >
            Create Account
          </Link>
        </p>

      </div>
    </section>
  );
}
