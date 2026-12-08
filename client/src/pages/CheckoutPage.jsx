
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';

const loadRazorpayScript = () => new Promise((resolve) => {
  if (window.Razorpay) {
    resolve(true);
    return;
  }

  const script = document.createElement('script');
  script.src = 'https://checkout.razorpay.com/v1/checkout.js';
  script.onload = () => resolve(true);
  script.onerror = () => resolve(false);
  document.body.appendChild(script);
});

function CheckoutPage() {
  const navigate = useNavigate();

  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [address, setAddress] = useState({
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
  });

  const [paymentMethod, setPaymentMethod] = useState('cod');

  useEffect(() => {
    const fetchCart = async () => {
      try {
        const response = await api.get('/cart');
        const currentCart = response.data.cart;

        if (!currentCart?.items?.length) {
          navigate('/cart');
          return;
        }

        setCart(currentCart);
      } catch (err) {
        setError(
          err.response?.data?.message || 'Unable to load your cart.'
        );
      } finally {
        setLoading(false);
      }
    };

    fetchCart();
  }, [navigate]);

  const handleAddressChange = (e) => {
    setAddress({
      ...address,
      [e.target.name]: e.target.value,
    });
  };

  const items = cart?.items || [];

  const subtotal = items.reduce(
    (total, item) => total + item.priceAtAdd * item.quantity,
    0
  );

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError('');

    try {
      setSubmitting(true);

      if (paymentMethod === 'cod') {
        const response = await api.post('/orders', {
          deliveryAddress: address,
          paymentMethod: 'cod',
        });

        navigate('/order-success', {
          state: { orders: response.data.orders },
        });
        return;
      }

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded) {
        setError(
          'Unable to load Razorpay Checkout. Please check your internet connection and try again.'
        );
        return;
      }

      const response = await api.post('/payments/razorpay/order', {
        deliveryAddress: address,
        paymentMethod: 'razorpay',
      });

      const paymentOrder = response.data;

      const options = {
        key: paymentOrder.keyId,
        amount: paymentOrder.amount,
        currency: paymentOrder.currency,
        name: 'MealMitra',
        description: 'Payment for your homemade meals',
        order_id: paymentOrder.razorpayOrderId,
        prefill: {
          name: address.fullName,
          contact: address.phone,
        },
        theme: { color: '#6F4E37' },

        handler: async (paymentResponse) => {
          try {
            setSubmitting(true);

            const verification = await api.post(
              '/payments/razorpay/verify',
              paymentResponse
            );

            navigate('/order-success', {
              state: { orders: verification.data.orders },
            });
          } catch (verificationError) {
            setError(
              verificationError.response?.data?.message ||
              'Payment was received but could not be verified. Please contact support before trying again.'
            );
          } finally {
            setSubmitting(false);
          }
        },
      };

      const checkout = new window.Razorpay(options);

      checkout.on('payment.failed', async (event) => {
        const failedPaymentId = event.error?.metadata?.payment_id;
        const failedOrderId = event.error?.metadata?.order_id || paymentOrder.razorpayOrderId;

        if (failedPaymentId) {
          try {
            await api.post('/payments/razorpay/failed', {
              razorpayOrderId: failedOrderId,
              razorpayPaymentId: failedPaymentId,
            });
          } catch (failureUpdateError) {
            // Keep the order pending if Razorpay failure confirmation is unavailable.
          }
        }

        setError(
          event.error?.description || 'Payment failed. Please try again.'
        );
      });

      checkout.open();
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to place your order.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading checkout...
      </div>
    );
  }

  if (!cart) {
    return (
      <div className="max-w-3xl mx-auto p-8 text-center">
        <p className="text-red-600">
          {error || 'Unable to load checkout.'}
        </p>

        <Link to="/cart" className="text-orange-600 mt-4 inline-block">
          Return to Cart
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-orange-50 py-10 px-4">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">
          Checkout
        </h1>

        <p className="text-gray-600 mb-8">
          Almost there! Enter your delivery details.
        </p>

        {error && (
          <p className="bg-red-100 text-red-700 p-3 rounded-lg mb-5">
            {error}
          </p>
        )}

        <form onSubmit={handlePlaceOrder}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Delivery Address */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-xl shadow-sm p-6">
                <h2 className="text-xl font-bold mb-5">
                  Delivery Address
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { name: 'fullName', label: 'Recipient Name', required: true },
                    { name: 'phone', label: '10-digit Phone Number', required: true },
                    { name: 'line1', label: 'Address Line 1', required: true },
                    { name: 'line2', label: 'Address Line 2', required: false },
                    { name: 'landmark', label: 'Landmark', required: false },
                    { name: 'city', label: 'City', required: true },
                    { name: 'state', label: 'State', required: true },
                    { name: 'pincode', label: '6-digit Pincode', required: true },
                  ].map((field) => (
                    <div key={field.name}>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        {field.label}
                      </label>

                      <input
                        type="text"
                        name={field.name}
                        value={address[field.name]}
                        onChange={handleAddressChange}
                        required={field.required}
                        maxLength={
                          field.name === 'phone' ? 10 :
                          field.name === 'pincode' ? 6 : undefined
                        }
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-orange-400"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Method */}
              <div className="bg-white rounded-xl shadow-sm p-6">
                <h2 className="text-xl font-bold mb-4">
                  Payment Method
                </h2>

                <div className="space-y-3">
                  {[
                    { value: 'cod', label: 'Cash on Delivery' },
                    {
                      value: 'razorpay',
                      label: 'Pay Online (UPI, Cards, Net Banking, Wallet)',
                    },
                  ].map((method) => (
                    <label
                      key={method.value}
                      className="flex items-center gap-3 border rounded-lg p-3 cursor-pointer hover:bg-orange-50"
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={method.value}
                        checked={paymentMethod === method.value}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      />

                      {method.label}
                    </label>
                  ))}
                </div>

                <p className="text-sm text-gray-500 mt-4">
                  Online payments open Razorpay Checkout in test mode. No real money is charged.
                </p>
              </div>
            </div>

            {/* Order Summary */}
            <div className="bg-white rounded-2xl shadow-md border border-orange-100 p-6 h-fit">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl font-bold text-gray-800">
                  Order Summary
                </h2>

                <span className="bg-orange-100 text-orange-700 text-xs font-semibold px-3 py-1 rounded-full">
                  {items.length} items
                </span>
              </div>

              {/* Individual Meal Details */}
              <div className="space-y-4 mb-6">
                {items.map((item) => (
                  <div
                    key={item._id}
                    className="bg-orange-50 rounded-xl p-4 border border-orange-100"
                  >
                    <div className="flex justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-800">
                          {item.meal?.name || 'Meal'}
                        </h3>

                        <p className="text-sm text-gray-600 mt-1">
                          Quantity: {item.quantity}
                        </p>

                        <p className="text-sm text-gray-600">
                          ₹{item.priceAtAdd} × {item.quantity}
                        </p>
                      </div>

                      <p className="font-bold text-orange-700 whitespace-nowrap">
                        ₹{item.priceAtAdd * item.quantity}
                      </p>
                    </div>

                    <div className="border-t border-orange-200 mt-3 pt-3">
                      {item.deliveryDate && (
                        <p className="text-xs text-gray-600">
                          <span className="font-semibold">
                            Delivery date:
                          </span>{' '}
                          {new Date(item.deliveryDate).toLocaleDateString('en-IN')}
                        </p>
                      )}

                      {item.deliverySlot && (
                        <p className="text-xs text-gray-600 mt-1">
                          <span className="font-semibold">
                            Time slot:
                          </span>{' '}
                          {item.deliverySlot}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Price Breakdown */}
              <div className="space-y-3 border-t border-gray-200 pt-4">
                <div className="flex justify-between text-gray-600">
                  <span>Items subtotal</span>
                  <span>₹{subtotal}</span>
                </div>

                <div className="flex justify-between text-gray-600">
                  <span>Delivery Fee</span>
                  <span>₹0</span>
                </div>

                <div className="flex justify-between text-lg font-bold text-gray-900 border-t pt-3">
                  <span>Grand Total</span>
                  <span className="text-orange-700">
                    ₹{subtotal}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white py-3 rounded-xl font-semibold mt-6 transition"
              >
                {submitting ? 'Placing Order...' : 'Place Order'}
              </button>

              <Link
                to="/cart"
                className="block text-center text-orange-600 mt-4 font-medium"
              >
                Back to Cart
              </Link>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CheckoutPage;
