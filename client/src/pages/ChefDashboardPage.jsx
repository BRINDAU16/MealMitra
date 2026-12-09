
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const DAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday',
  'Thursday', 'Friday', 'Saturday'
];

const formatPrice = (price) => Number(price || 0).toLocaleString('en-IN');

export default function ChefDashboardPage() {
  const { user, loading, isAuthenticated, isChef } = useAuth();

  const [meals, setMeals] = useState([]);
  const [mealsLoading, setMealsLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingMealId, setEditingMealId] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [success, setSuccess] = useState('');

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [orderError, setOrderError] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  const [activeTab, setActiveTab] = useState('meals');
  const [orderFilter, setOrderFilter] = useState('today');

  const initialFormData = {
    name: '',
    description: '',
    cuisine: 'South Indian',
    category: 'Lunch Thalis',
    dietType: 'veg',
    price: '',
    discountedPrice: '',
    availability: {
      days: [1, 2, 3, 4, 5, 6],
      slots: ['Lunch (12pm–2pm)'],
      maxOrdersPerSlot: 20,
    },
  };

  const [formData, setFormData] = useState(initialFormData);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleAvailabilityChange = (type, value) => {
    setFormData((prev) => {
      const currentValues = prev.availability[type];

      const updatedValues = currentValues.includes(value)
        ? currentValues.filter((item) => item !== value)
        : [...currentValues, value];

      return {
        ...prev,
        availability: {
          ...prev.availability,
          [type]: updatedValues,
        },
      };
    });
  };

  const resetForm = () => {
    setFormData(initialFormData);
    setSelectedImage(null);
    setEditingMealId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (formData.availability.days.length === 0) {
      setError('Please select at least one available day.');
      return;
    }

    if (formData.availability.slots.length === 0) {
      setError('Please select at least one delivery slot.');
      return;
    }

    if (formData.availability.maxOrdersPerSlot < 1) {
      setError('Maximum orders per slot must be at least 1.');
      return;
    }

    const regularPrice = Number(formData.price);
    const discountedPrice = formData.discountedPrice
      ? Number(formData.discountedPrice)
      : undefined;

    if (
      discountedPrice !== undefined &&
      (discountedPrice <= 0 || discountedPrice >= regularPrice)
    ) {
      setError('Discounted price must be greater than 0 and lower than regular price.');
      return;
    }

    try {
      let imageUrl = '';

      if (selectedImage) {
        const imageData = new FormData();
        imageData.append('image', selectedImage);

        const uploadResponse = await api.post('/upload', imageData);
        imageUrl = uploadResponse.data.imageUrl;
      }

      const mealData = {
        ...formData,
        ...(imageUrl ? { images: [imageUrl] } : {}),
        price: regularPrice,
        discountedPrice,
      };

      if (editingMealId) {
        await api.put(`/meals/${editingMealId}`, mealData);
        setSuccess('Meal updated successfully!');
      } else {
        await api.post('/meals', mealData);
        setSuccess('Meal added successfully!');
      }

      const response = await api.get('/meals/chef/my-meals');
      setMeals(response.data.meals);

      resetForm();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save meal.');
    }
  };

  const handleEditMeal = (meal) => {
    setFormData({
      name: meal.name,
      description: meal.description || '',
      cuisine: meal.cuisine,
      category: meal.category,
      dietType: meal.dietType,
      price: meal.price,
      discountedPrice: meal.discountedPrice || '',
      availability: {
        days: meal.availability?.days || [],
        slots: meal.availability?.slots || [],
        maxOrdersPerSlot: meal.availability?.maxOrdersPerSlot || 20,
      },
    });

    setSelectedImage(null);
    setEditingMealId(meal._id);
    setShowForm(true);
    setError('');
    setSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleAvailability = async (meal) => {
    try {
      setError('');

      await api.patch(`/meals/${meal._id}/availability`, {
        isAvailable: !meal.isAvailable,
      });

      const response = await api.get('/meals/chef/my-meals');
      setMeals(response.data.meals);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update meal availability.');
    }
  };

  const handleDeleteMeal = async (mealId) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this dish?'
    );

    if (!confirmed) return;

    try {
      await api.delete(`/meals/${mealId}`);

      setMeals((prev) => prev.filter((meal) => meal._id !== mealId));
      setSuccess('Meal deleted successfully!');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete meal.');
    }
  };

  const fetchOrders = async () => {
    try {
      setOrderError('');
      const response = await api.get('/orders/chef');
      setOrders(response.data.orders);
    } catch (err) {
      setOrderError(err.response?.data?.message || 'Could not load orders.');
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId, status) => {
    try {
      setUpdatingOrderId(orderId);
      setOrderError('');

      await api.patch(`/orders/${orderId}/status`, { status });
      await fetchOrders();
    } catch (err) {
      setOrderError(
        err.response?.data?.message || 'Could not update order status.'
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const filteredOrders = orderFilter === 'today'
    ? orders.filter((order) => {
        const today = new Date();

        return order.items.some((item) => {
          const deliveryDate = new Date(item.deliveryDate);

          return (
            deliveryDate.getDate() === today.getDate() &&
            deliveryDate.getMonth() === today.getMonth() &&
            deliveryDate.getFullYear() === today.getFullYear()
          );
        });
      })
    : orders;

  useEffect(() => {
    const fetchMeals = async () => {
      try {
        const response = await api.get('/meals/chef/my-meals');
        setMeals(response.data.meals);
      } catch (err) {
        setError('Could not load your meals.');
      } finally {
        setMealsLoading(false);
      }
    };

    if (isAuthenticated && isChef) {
      fetchMeals();
      fetchOrders();
    }
  }, [isAuthenticated, isChef, user]);

  if (loading) {
    return <p className="text-center py-12">Loading...</p>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isChef) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="text-3xl font-bold">Chef Dashboard</h1>

      <p className="text-gray-600 mt-2">
        Welcome, {user.name}!
      </p>

      {/* Dashboard Tabs */}
      <div className="flex flex-wrap gap-3 mt-8 mb-6">
        <button
          onClick={() => setActiveTab('meals')}
          className={`px-6 py-3 rounded-lg font-semibold transition ${
            activeTab === 'meals'
              ? 'bg-[#6F4E37] text-white'
              : 'bg-white text-[#6F4E37] border'
          }`}
        >
          🍱 Manage Meals
        </button>

        <button
          onClick={() => setActiveTab('orders')}
          className={`px-6 py-3 rounded-lg font-semibold transition ${
            activeTab === 'orders'
              ? 'bg-[#6F4E37] text-white'
              : 'bg-white text-[#6F4E37] border'
          }`}
        >
          📋 Customer Orders
        </button>
      </div>

      {/* Manage Meals */}
      {activeTab === 'meals' && (
        <div className="bg-white rounded-xl shadow-md border p-5 sm:p-6 mt-8">
          <h2 className="text-xl font-semibold">Manage Your Meals</h2>

          <button
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                setEditingMealId(null);
                setFormData(initialFormData);
                setShowForm(true);
              }
            }}
            className="mt-4 bg-[#6F4E37] text-white px-5 py-2 rounded-lg hover:bg-[#583C29]"
          >
            {showForm ? 'Close Form' : '+ Add New Dish'}
          </button>

          {showForm && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block font-medium mb-1">Dish Name</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  minLength={3}
                  className="w-full border rounded-lg p-3"
                  placeholder="Enter dish name"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  className="w-full border rounded-lg p-3"
                  placeholder="Describe your dish"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Dish Image</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setSelectedImage(e.target.files[0])}
                  className="w-full border rounded-lg p-3"
                />
                <p className="text-sm text-gray-500 mt-1">
                  Upload JPG, PNG or WEBP (maximum 5 MB).
                  {editingMealId && ' Leave empty to keep the current image.'}
                </p>
              </div>

              <div>
                <label className="block font-medium mb-1">Cuisine</label>
                <select
                  name="cuisine"
                  value={formData.cuisine}
                  onChange={handleChange}
                  className="w-full border rounded-lg p-3"
                >
                  {[
                    'South Indian', 'North Indian', 'Maharashtrian',
                    'Bengali', 'Gujarati', 'Punjabi', 'Rajasthani',
                    'Kerala', 'Goan', 'Hyderabadi', 'Continental',
                    'Chinese', 'Other'
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Category</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  className="w-full border rounded-lg p-3"
                >
                  {[
                    'Lunch Thalis', 'Dinner Combos', 'Healthy Millet Bowls',
                    'Breakfast Tiffins', 'High-Protein Home Meals',
                    'Festive Specials', 'Snacks', 'Desserts'
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Diet Type</label>
                <select
                  name="dietType"
                  value={formData.dietType}
                  onChange={handleChange}
                  className="w-full border rounded-lg p-3"
                >
                  <option value="veg">Vegetarian</option>
                  <option value="non-veg">Non-Vegetarian</option>
                  <option value="vegan">Vegan</option>
                  <option value="jain">Jain</option>
                </select>
              </div>

              <div>
                <label className="block font-medium mb-1">Price (₹)</label>
                <input
                  type="number"
                  name="price"
                  value={formData.price}
                  onChange={handleChange}
                  required
                  min="1"
                  className="w-full border rounded-lg p-3"
                  placeholder="Enter price"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Discounted Price (Optional)
                </label>
                <input
                  type="number"
                  name="discountedPrice"
                  value={formData.discountedPrice}
                  onChange={handleChange}
                  min="1"
                  className="w-full border rounded-lg p-3"
                  placeholder="Enter discounted price"
                />
              </div>

              {/* Available Days */}
              <div>
                <label className="block font-medium mb-2">Available Days</label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {DAYS.map((day, index) => (
                    <label key={day} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={formData.availability.days.includes(index)}
                        onChange={() => handleAvailabilityChange('days', index)}
                      />
                      {day}
                    </label>
                  ))}
                </div>
              </div>

              {/* Available Delivery Slots */}
              <div>
                <label className="block font-medium mb-2">
                  Available Delivery Slots
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    'Breakfast (7am–10am)',
                    'Lunch (12pm–2pm)',
                    'Evening Snack (4pm–6pm)',
                    'Dinner (7pm–9pm)',
                  ].map((slot) => (
                    <label key={slot} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={formData.availability.slots.includes(slot)}
                        onChange={() => handleAvailabilityChange('slots', slot)}
                      />
                      {slot}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Maximum Orders Per Slot
                </label>

                <input
                  type="number"
                  min="1"
                  value={formData.availability.maxOrdersPerSlot}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      availability: {
                        ...prev.availability,
                        maxOrdersPerSlot: Number(e.target.value),
                      },
                    }))
                  }
                  required
                  className="w-full border rounded-lg p-3"
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  className="bg-[#6F4E37] text-white px-6 py-3 rounded-lg hover:bg-[#583C29]"
                >
                  {editingMealId ? 'Save Changes' : 'Add Dish'}
                </button>

                {editingMealId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="border px-6 py-3 rounded-lg"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>
            </form>
          )}

          <p className="text-gray-600 mt-4">
            Add new dishes and manage your homemade meal menu.
          </p>

          {success && (
            <p className="text-green-600 mt-3">{success}</p>
          )}

          {error && (
            <p className="text-red-600 mt-3">{error}</p>
          )}

          {mealsLoading ? (
            <p className="mt-6">Loading your meals...</p>
          ) : meals.length === 0 ? (
            <p className="mt-6 text-gray-500">
              You haven't added any meals yet.
            </p>
          ) : (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
              {meals.map((meal) => {
                const hasDiscount =
                  meal.discountedPrice != null &&
                  Number(meal.discountedPrice) > 0 &&
                  Number(meal.discountedPrice) < Number(meal.price);

                const discountPercentage = hasDiscount
                  ? Math.round(
                      ((meal.price - meal.discountedPrice) / meal.price) * 100
                    )
                  : 0;

                return (
                  <div
                    key={meal._id}
                    className="border rounded-xl overflow-hidden shadow-sm hover:shadow-md transition"
                  >
                    {meal.images?.[0] ? (
                      <img
                        src={meal.images[0]}
                        alt={meal.name}
                        className="w-full h-48 object-cover"
                      />
                    ) : (
                      <div className="w-full h-48 bg-amber-50 flex items-center justify-center text-5xl">
                        🍲
                      </div>
                    )}

                    <div className="p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-lg font-bold">{meal.name}</h3>

                        <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                          meal.isAvailable
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}>
                          {meal.isAvailable ? 'Available' : 'Unavailable'}
                        </span>
                      </div>

                      <p className="text-sm text-gray-500 mt-1">
                        {meal.cuisine} · {meal.category}
                      </p>

                      <p className="text-sm text-gray-600 mt-3">
                        {meal.description || 'No description added.'}
                      </p>

                      {/* Price and Discount */}
                      <div className="mt-4">
                        {hasDiscount ? (
                          <>
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="text-2xl font-bold text-green-700">
                                ₹{formatPrice(meal.discountedPrice)}
                              </span>

                              <span className="text-gray-400 line-through">
                                ₹{formatPrice(meal.price)}
                              </span>

                              <span className="bg-red-100 text-red-700 text-xs font-bold px-2 py-1 rounded-full">
                                {discountPercentage}% OFF
                              </span>
                            </div>

                            <p className="text-xs text-green-700 mt-1">
                              You save ₹{formatPrice(meal.price - meal.discountedPrice)} per order
                            </p>
                          </>
                        ) : (
                          <p className="text-2xl font-bold text-[#6F4E37]">
                            ₹{formatPrice(meal.price)}
                          </p>
                        )}
                      </div>

                      {/* Availability Information */}
                      <div className="mt-4 bg-amber-50 rounded-lg p-3">
                        <p className="text-sm font-semibold text-gray-800">
                          📅 Available Days
                        </p>

                        <p className="text-sm text-gray-600 mt-1">
                          {meal.availability?.days?.length
                            ? meal.availability.days
                                .slice()
                                .sort((a, b) => a - b)
                                .map((day) => DAYS[day])
                                .join(', ')
                            : 'Not specified'}
                        </p>

                        <p className="text-sm font-semibold text-gray-800 mt-3">
                          🕒 Delivery Slots
                        </p>

                        <p className="text-sm text-gray-600 mt-1">
                          {meal.availability?.slots?.length
                            ? meal.availability.slots.join(' · ')
                            : 'Not specified'}
                        </p>

                        <p className="text-xs text-gray-500 mt-2">
                          Max {meal.availability?.maxOrdersPerSlot || 20} orders per slot
                        </p>
                      </div>

                      {/* Meal Actions */}
                      <div className="flex flex-wrap gap-3 mt-5 pt-4 border-t">
                        <button
                          onClick={() => handleEditMeal(meal)}
                          className="text-sm text-[#6F4E37] font-semibold hover:underline"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => handleToggleAvailability(meal)}
                          className="text-sm text-blue-600 font-semibold hover:underline"
                        >
                          {meal.isAvailable ? 'Mark Unavailable' : 'Mark Available'}
                        </button>

                        <button
                          onClick={() => handleDeleteMeal(meal._id)}
                          className="text-sm text-red-600 font-semibold hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Customer Orders */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-xl shadow-md border p-5 sm:p-6 mt-8">
          <h2 className="text-xl font-semibold">Customer Orders</h2>

          <div className="flex flex-wrap gap-3 mt-4">
            <button
              onClick={() => setOrderFilter('today')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                orderFilter === 'today'
                  ? 'bg-[#6F4E37] text-white'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              Today's Deliveries
            </button>

            <button
              onClick={() => setOrderFilter('all')}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                orderFilter === 'all'
                  ? 'bg-[#6F4E37] text-white'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              All Orders
            </button>
          </div>

          <p className="text-gray-600 mt-2">
            View incoming orders and update their delivery status.
          </p>

          {orderError && (
            <p className="text-red-600 mt-4">{orderError}</p>
          )}

          {ordersLoading ? (
            <p className="mt-6">Loading orders...</p>
          ) : filteredOrders.length === 0 ? (
            <p className="mt-6 text-gray-500">
              No orders found for this filter.
            </p>
          ) : (
            <div className="mt-6 space-y-4">
              {filteredOrders.map((order) => (
                <div key={order._id} className="border rounded-xl p-5">
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">
                        Order #{order.orderNumber}
                      </h3>

                      <p className="text-sm text-gray-500">
                        {new Date(order.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <span className="text-sm font-semibold capitalize">
                      {order.status.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2">
                    {order.items.map((item, index) => (
                      <div key={index} className="flex justify-between text-sm gap-3">
                        <div>
                          <p className="font-medium">
                            {item.mealName} × {item.quantity}
                          </p>

                          <p className="text-xs text-gray-500">
                            Delivery: {new Date(item.deliveryDate).toLocaleDateString('en-IN')}
                            {' · '}
                            {item.deliverySlot}
                          </p>
                        </div>

                        <span className="shrink-0">
                          ₹{item.unitPrice * item.quantity}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 pt-3 border-t flex justify-between font-semibold">
                    <span>Total</span>
                    <span>₹{order.totalAmount}</span>
                  </div>

                  <div className="mt-4">
                    {order.status === 'cancelled' ? (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                        <p className="text-red-700 font-semibold">
                          🚫 Order Cancelled
                        </p>

                        <p className="text-sm text-red-600 mt-1">
                          This order was cancelled by the customer.
                        </p>
                      </div>
                    ) : order.status === 'delivered' ? (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                        <p className="text-green-700 font-semibold">
                          ✓ Order Delivered
                        </p>

                        <p className="text-sm text-green-600 mt-1">
                          This order has been successfully completed.
                        </p>
                      </div>
                    ) : (
                      <>
                        <label className="block text-sm font-medium mb-2">
                          Update Order Status
                        </label>

                        <select
                          value={order.status}
                          onChange={(e) =>
                            handleUpdateOrderStatus(order._id, e.target.value)
                          }
                          disabled={updatingOrderId === order._id}
                          className="w-full sm:w-auto border rounded-lg p-3"
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="preparing">Preparing</option>
                          <option value="out_for_delivery">Out for Delivery</option>
                          <option value="delivered">Delivered</option>
                        </select>

                        {updatingOrderId === order._id && (
                          <p className="text-sm text-gray-500 mt-2">
                            Updating status...
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
