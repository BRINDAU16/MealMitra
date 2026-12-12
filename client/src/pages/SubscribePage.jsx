
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const deliverySlots = [
  'Breakfast (7am–10am)',
  'Lunch (12pm–2pm)',
  'Evening Snack (4pm–6pm)',
  'Dinner (7pm–9pm)',
];

const weekDays = [
  { label: 'Sunday', value: 0 },
  { label: 'Monday', value: 1 },
  { label: 'Tuesday', value: 2 },
  { label: 'Wednesday', value: 3 },
  { label: 'Thursday', value: 4 },
  { label: 'Friday', value: 5 },
  { label: 'Saturday', value: 6 },
];

export default function SubscribePage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, isCustomer, isChef } = useAuth();

  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  const [plan, setPlan] = useState('weekly');
  const [dietPreference, setDietPreference] = useState('any');
  const [preferredSlots, setPreferredSlots] = useState([]);
  const [preferredDays, setPreferredDays] = useState([]);
  const [budgetPerMeal, setBudgetPerMeal] = useState('');
  const [startDate, setStartDate] = useState(todayString);

  const [address, setAddress] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setAddress((previous) => ({
        ...previous,
        fullName: user.name || previous.fullName,
        phone: user.phone || previous.phone,
      }));
    }
  }, [user]);

  const toggleSlot = (slot) => {
    setPreferredSlots((previous) =>
      previous.includes(slot)
        ? previous.filter((item) => item !== slot)
        : [...previous, slot]
    );
  };

  const toggleDay = (day) => {
    setPreferredDays((previous) =>
      previous.includes(day)
        ? previous.filter((item) => item !== day)
        : [...previous, day]
    );
  };

  const handleAddressChange = (e) => {
    setAddress((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (submitting) return;

    setError('');
    setSuccess('');

    if (!isAuthenticated || !isCustomer) {
      navigate('/login');
      return;
    }

    const requiredFields = [
      'fullName',
      'phone',
      'line1',
      'city',
      'state',
      'pincode',
    ];

    if (requiredFields.some((field) => !address[field].trim())) {
      setError('Please fill in all delivery address fields.');
      return;
    }

    if (
      budgetPerMeal !== '' &&
      (!Number.isFinite(Number(budgetPerMeal)) ||
        Number(budgetPerMeal) < 0)
    ) {
      setError('Please enter a valid meal budget.');
      return;
    }

    try {
      setSubmitting(true);

      await api.post('/subscriptions', {
        plan,
        dietPreference,
        preferredSlots,
        preferredDays,
        budgetPerMeal,
        startDate,
        deliveryAddress: {
          ...address,
          fullName: address.fullName.trim(),
          phone: address.phone.trim(),
          line1: address.line1.trim(),
          city: address.city.trim(),
          state: address.state.trim(),
          pincode: address.pincode.trim(),
        },
      });

      setSuccess('Your MealMitra subscription was created successfully!');

      setTimeout(() => {
        navigate('/my-subscriptions');
      }, 1000);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Could not create subscription.'
      );
    } finally {
      setSubmitting(false);
    }
  };
if (!isAuthenticated || !isCustomer) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="text-center mb-10">
        <h1 className="text-3xl font-bold text-gray-800">
          MealMitra Meal Plans
        </h1>
        <p className="text-gray-600 mt-2">
          Enjoy affordable, home-cooked meals with flexible subscription plans.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-5">
        {[
          {
            value: 'daily',
            label: 'Daily Plan',
            duration: '1 Day',
            description: 'A flexible option for a single day.',
          },
          {
            value: 'weekly',
            label: 'Weekly Plan',
            duration: '7 Days',
            description: 'Plan your home-style meals for the week.',
          },
          {
            value: 'monthly',
            label: 'Monthly Plan',
            duration: '30 Days',
            description: 'A convenient option for everyday dining.',
          },
        ].map((item) => (
          <div
            key={item.value}
            className="bg-white border rounded-2xl p-6 shadow-sm flex flex-col"
          >
            <h2 className="text-xl font-bold text-gray-800">
              {item.label}
            </h2>

            <p className="text-orange-700 font-semibold mt-2">
              {item.duration}
            </p>

            <p className="text-gray-600 text-sm mt-3 flex-grow">
              {item.description}
            </p>

            <button
              onClick={() =>
              navigate(
                isChef
                  ? '/chef/dashboard'
                  : '/login',
                { state: { from: '/subscribe' } }
              )
            }
              className="mt-6 w-full bg-orange-600 hover:bg-orange-700 text-white font-semibold py-3 rounded-lg"
            >
              {isChef
                ? 'Chef Dashboard'
                : 'Login to Subscribe'}
            </button>
          </div>
        ))}
      </div>

      {!isAuthenticated && (
        <p className="text-center text-gray-600 mt-8">
          Already have an account?{' '}
          <button
            onClick={() => navigate('/login', { state: { from: '/subscribe' } })}
            className="text-orange-700 font-semibold"
          >
            Sign In
          </button>
        </p>
      )}
    </div>
  );
}


  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <button
        onClick={() => navigate('/')}
        className="text-orange-700 font-semibold mb-6"
      >
        ← Back to Home
      </button>

      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800">
          MealMitra Meal Plans
        </h1>
        <p className="text-gray-600 mt-2">
          Enjoy regular home-cooked meals from available chefs.
          Choose your preferences and let us handle the rest.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl shadow-sm border p-6 md:p-8 space-y-7"
      >
        <section>
          <h2 className="text-xl font-bold text-gray-800 mb-4">
            1. Choose Your Plan
          </h2>

          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { value: 'daily', label: 'Daily', detail: '1 day' },
              { value: 'weekly', label: 'Weekly', detail: '7 days' },
              { value: 'monthly', label: 'Monthly', detail: '30 days' },
            ].map((item) => (
              <label
                key={item.value}
                className={`border rounded-xl p-4 cursor-pointer ${
                  plan === item.value
                    ? 'border-orange-600 bg-orange-50'
                    : 'border-gray-200'
                }`}
              >
                <input
                  type="radio"
                  name="plan"
                  value={item.value}
                  checked={plan === item.value}
                  onChange={(e) => setPlan(e.target.value)}
                  className="mr-2 accent-orange-600"
                />
                <span className="font-semibold">{item.label}</span>
                <p className="text-sm text-gray-500 mt-1">{item.detail}</p>
              </label>
            ))}
          </div>
        </section>

        <section className="border-t pt-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">
            2. Food Preferences
          </h2>

          <label className="block font-medium text-gray-700 mb-2">
            What kind of food do you prefer?
          </label>

          <select
            value={dietPreference}
            onChange={(e) => setDietPreference(e.target.value)}
            className="w-full border rounded-lg p-3"
          >
            <option value="any">No preference - All food types</option>
            <option value="veg">Vegetarian</option>
            <option value="non-veg">Non-vegetarian</option>
            <option value="vegan">Vegan</option>
          </select>

          <div className="mt-5">
            <label className="block font-medium text-gray-700 mb-2">
              Preferred budget per meal (₹)
            </label>
            <input
              type="number"
              min="0"
              value={budgetPerMeal}
              onChange={(e) => setBudgetPerMeal(e.target.value)}
              placeholder="Leave empty for any budget"
              className="w-full border rounded-lg p-3"
            />
          </div>
        </section>

        <section className="border-t pt-6">
          <h2 className="text-xl font-bold text-gray-800 mb-2">
            3. Delivery Preferences
          </h2>

          <p className="text-sm text-gray-500 mb-4">
            Select your preferences or leave everything unchecked for
            maximum flexibility.
          </p>

          <label className="block font-medium text-gray-700 mb-3">
            Preferred delivery slots
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            {deliverySlots.map((slot) => (
              <label
                key={slot}
                className="flex items-center gap-3 border rounded-lg p-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={preferredSlots.includes(slot)}
                  onChange={() => toggleSlot(slot)}
                  className="accent-orange-600"
                />
                <span className="text-sm">{slot}</span>
              </label>
            ))}
          </div>

          <p className="text-xs text-gray-500 mt-2">
            No selection means any available delivery slot.
          </p>

          <label className="block font-medium text-gray-700 mt-6 mb-3">
            Preferred delivery days
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {weekDays.map((day) => (
              <label
                key={day.value}
                className="flex items-center gap-2 border rounded-lg p-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={preferredDays.includes(day.value)}
                  onChange={() => toggleDay(day.value)}
                  className="accent-orange-600"
                />
                <span className="text-sm">{day.label}</span>
              </label>
            ))}
          </div>

          <p className="text-xs text-gray-500 mt-2">
            No selection means any available day.
          </p>

          <div className="mt-5">
            <label className="block font-medium text-gray-700 mb-2">
              Subscription Start Date
            </label>
            <input
              type="date"
              min={todayString}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
              className="w-full border rounded-lg p-3"
            />
          </div>
        </section>

        <section className="border-t pt-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">
            4. Delivery Address
          </h2>

          {[
            ['fullName', 'Full Name'],
            ['phone', 'Phone Number'],
            ['line1', 'House No. / Street Address'],
            ['city', 'City'],
            ['state', 'State'],
            ['pincode', 'PIN Code'],
          ].map(([name, label]) => (
            <div key={name} className="mb-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {label}
              </label>
              <input
                name={name}
                value={address[name]}
                onChange={handleAddressChange}
                required
                className="w-full border rounded-lg p-3"
                placeholder={label}
              />
            </div>
          ))}
        </section>


        <div className="bg-orange-50 rounded-xl p-4">
          <p className="font-semibold text-gray-800">
            Your subscription summary
          </p>
          <p className="text-sm text-gray-600 mt-2">
            Plan: {plan.charAt(0).toUpperCase() + plan.slice(1)}
          </p>
          <p className="text-sm text-gray-600">
            Food preference: {dietPreference === 'any' ? 'No preference' : dietPreference}
          </p>
          <p className="text-sm text-gray-600">
            Delivery: {preferredSlots.length ? preferredSlots.join(', ') : 'Any available slot'}
          </p>
          <p className="text-sm text-gray-600">
            Days: {preferredDays.length
              ? weekDays
                  .filter((day) => preferredDays.includes(day.value))
                  .map((day) => day.label)
                  .join(', ')
              : 'Any available day'}
          </p>
          <p className="text-xs text-gray-500 mt-2">
            Meal availability and final charges will depend on available
            meals and chefs. This demo currently records your preferences;
            automatic meal assignment is a separate feature.
          </p>
        </div>

        {error && (
          <p className="text-red-600 text-sm">{error}</p>
        )}

        {success && (
          <p className="text-green-700 text-sm">{success}</p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-semibold py-3 rounded-lg"
        >
          {submitting ? 'Creating Subscription...' : 'Create Subscription'}
        </button>
      </form>
    </div>
  );
}
