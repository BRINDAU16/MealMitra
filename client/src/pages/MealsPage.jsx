
import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function MealsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isCustomer } = useAuth();

  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(searchParams.get('search') || '');

  const [selectedMeal, setSelectedMeal] = useState(null);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliverySlot, setDeliverySlot] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [cartMessage, setCartMessage] = useState('');
  const [cartError, setCartError] = useState('');
  const [adding, setAdding] = useState(false);

  const cuisine = searchParams.get('cuisine') || '';
  const category = searchParams.get('category') || '';
  const dietType = searchParams.get('dietType') || '';

  const canAddToCart = !user || isCustomer;

  useEffect(() => {
    setSearch(searchParams.get('search') || '');
  }, [searchParams]);

  useEffect(() => {
    const fetchMeals = async () => {
      try {
        setLoading(true);
        setError('');

        const params = {};

        if (searchParams.get('search')) params.search = searchParams.get('search');
        if (cuisine) params.cuisine = cuisine;
        if (category) params.category = category;
        if (dietType) params.dietType = dietType;

        const response = await api.get('/meals', { params });
        setMeals(response.data.meals);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load meals.');
      } finally {
        setLoading(false);
      }
    };

    fetchMeals();
  }, [searchParams, cuisine, category, dietType]);

  const handleSearch = (event) => {
    event.preventDefault();
    const newParams = new URLSearchParams(searchParams);

    if (search.trim()) newParams.set('search', search.trim());
    else newParams.delete('search');

    setSearchParams(newParams);
  };

  const handleFilter = (name, value) => {
    const newParams = new URLSearchParams(searchParams);

    if (value) newParams.set(name, value);
    else newParams.delete(name);

    setSearchParams(newParams);
  };

  const clearFilters = () => {
    setSearch('');
    setSearchParams({});
  };

  const openCartForm = (meal) => {
    if (!user) {
      navigate('/login');
      return;
    }

    setSelectedMeal(meal);
    setDeliveryDate('');
    setDeliverySlot(meal.availability?.slots?.[0] || '');
    setQuantity(1);
    setCartMessage('');
    setCartError('');
  };

  const handleAddToCart = async (event) => {
    event.preventDefault();

    if (!deliveryDate || !deliverySlot) {
      setCartError('Please select a delivery date and slot.');
      return;
    }

    const selectedDay = new Date(deliveryDate + 'T00:00:00').getDay();
    const availableDays = selectedMeal.availability?.days || [];

    if (availableDays.length > 0 && !availableDays.includes(selectedDay)) {
      setCartError('This meal is not available on that day.');
      return;
    }

    try {
      setAdding(true);
      setCartError('');
      setCartMessage('');

      await api.post('/cart/items', {
        mealId: selectedMeal._id,
        quantity: Number(quantity),
        deliveryDate,
        deliverySlot,
      });

      setCartMessage(`${selectedMeal.name} added to your cart successfully!`);
      setSelectedMeal(null);
    } catch (err) {
      setCartError(err.response?.data?.message || 'Could not add meal to cart.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <h1 className="text-3xl font-bold mb-2">Explore Homemade Meals</h1>

      <p className="text-gray-600 mb-8">
        Fresh, delicious meals prepared by home chefs.
      </p>

      {cartMessage && (
        <div className="bg-green-100 text-green-800 p-4 rounded-lg mb-5">
          {cartMessage}
          <button onClick={() => navigate('/cart')} className="ml-3 underline font-semibold">
            View Cart
          </button>
        </div>
      )}

      {cartError && (
        <div className="bg-red-100 text-red-700 p-4 rounded-lg mb-5">
          {cartError}
        </div>
      )}

      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 mb-5">
        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search for meals..."
          className="flex-1 border rounded-lg px-4 py-3"
        />

        <button type="submit" className="bg-amber-800 text-white px-6 py-3 rounded-lg">
          Search
        </button>
      </form>

      <div className="flex flex-wrap gap-3 mb-8">
        <select value={cuisine} onChange={(event) => handleFilter('cuisine', event.target.value)} className="border rounded-lg px-4 py-2">
          <option value="">All Cuisines</option>
          <option value="South Indian">South Indian</option>
          <option value="North Indian">North Indian</option>
          <option value="Kerala">Kerala</option>
          <option value="Punjabi">Punjabi</option>
        </select>

        <select value={category} onChange={(event) => handleFilter('category', event.target.value)} className="border rounded-lg px-4 py-2">
          <option value="">All Categories</option>
          <option value="Lunch Thalis">Lunch Thalis</option>
          <option value="Dinner Combos">Dinner Combos</option>
          <option value="Breakfast Tiffins">Breakfast Tiffins</option>
          <option value="Healthy Millet Bowls">Healthy Millet Bowls</option>
        </select>

        <select value={dietType} onChange={(event) => handleFilter('dietType', event.target.value)} className="border rounded-lg px-4 py-2">
          <option value="">All Food Types</option>
          <option value="veg">Vegetarian</option>
          <option value="non-veg">Non-Vegetarian</option>
          <option value="vegan">Vegan</option>
        </select>

        <button type="button" onClick={clearFilters} className="text-amber-800 underline px-2">
          Clear Filters
        </button>
      </div>

      {loading ? (
        <p className="text-center py-12">Loading meals...</p>
      ) : error ? (
        <p className="text-center py-12 text-red-600">{error}</p>
      ) : meals.length === 0 ? (
        <p className="text-center py-12">No meals found. Try changing your search or filters.</p>
      ) : (
        <>
          <p className="text-gray-500 mb-5">Showing {meals.length} meals</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {meals.map((meal) => {
              const hasDiscount =
                meal.discountedPrice != null &&
                Number(meal.discountedPrice) > 0 &&
                Number(meal.discountedPrice) < Number(meal.price);

              const discountPercentage = hasDiscount
                ? Math.round(((meal.price - meal.discountedPrice) / meal.price) * 100)
                : 0;

              return (
                <div key={meal._id} className="bg-white rounded-xl shadow-md overflow-hidden border flex flex-col">
                  {meal.images?.[0] ? (
                    <img src={meal.images[0]} alt={meal.name} className="w-full h-48 object-cover" />
                  ) : (
                    <div className="w-full h-48 bg-gray-100 flex items-center justify-center text-gray-400">
                      No image available
                    </div>
                  )}

                  <div className="p-5 flex flex-col flex-1">
                    <h2 className="text-xl font-semibold">{meal.name}</h2>

                    <p className="text-gray-500 text-sm mt-1">
                      {meal.cuisine} · {meal.category}
                    </p>

                    <p className="text-gray-600 mt-3">{meal.description}</p>

                    <div className="mt-4 flex items-center gap-2 flex-wrap">
                      {hasDiscount ? (
                        <>
                          <span className="font-bold text-xl text-green-700">
                            ₹{meal.discountedPrice}
                          </span>
                          <span className="text-gray-500 line-through">
                            ₹{meal.price}
                          </span>
                          <span className="text-xs font-semibold bg-red-100 text-red-700 px-2 py-1 rounded-full">
                            {discountPercentage}% OFF
                          </span>
                        </>
                      ) : (
                        <span className="font-bold text-xl">₹{meal.price}</span>
                      )}
                    </div>

                    <p className="text-sm text-gray-500 mt-3">
                      Prepared by {meal.chef?.name || 'Home Chef'}
                    </p>

                    <span className="inline-block mt-3 px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm self-start">
                      {meal.dietType}
                    </span>

                    {canAddToCart && (
                      <div className="mt-auto pt-4">
                        <button
                          onClick={() => openCartForm(meal)}
                          className="w-full py-3 bg-amber-800 text-white rounded-lg hover:bg-amber-900"
                        >
                          Add to Cart
                        </button>
                      </div>
                    )}

                    {selectedMeal?._id === meal._id && canAddToCart && (
                      <form onSubmit={handleAddToCart} className="mt-4 p-4 bg-amber-50 rounded-lg space-y-3">
                        <h3 className="font-semibold">Select Delivery Details</h3>

                        <div>
                          <label className="block text-sm mb-1">Delivery Date</label>
                          <input
                            type="date"
                            value={deliveryDate}
                            min={new Date().toLocaleDateString('en-CA')}
                            onChange={(event) => setDeliveryDate(event.target.value)}
                            required
                            className="w-full border rounded-lg p-2"
                          />
                        </div>

                        <div>
                          <label className="block text-sm mb-1">Delivery Slot</label>
                          <select
                            value={deliverySlot}
                            onChange={(event) => setDeliverySlot(event.target.value)}
                            required
                            className="w-full border rounded-lg p-2"
                          >
                            {meal.availability?.slots?.map((slot) => (
                              <option key={slot} value={slot}>{slot}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm mb-1">Quantity</label>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            value={quantity}
                            onChange={(event) => setQuantity(Number(event.target.value))}
                            required
                            className="w-full border rounded-lg p-2"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={adding}
                          className="w-full bg-green-700 text-white py-2 rounded-lg disabled:opacity-50"
                        >
                          {adding ? 'Adding...' : 'Confirm Add to Cart'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedMeal(null)}
                          className="w-full text-gray-600 py-2"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
