import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  createCheckoutFingerprint,
  confirmRazorpayPayment,
  createCodOrder,
  createRazorpayOptions,
  createRazorpayOrder,
  getOrCreateIdempotencyKey,
  paymentErrorMessage,
} from '../utils/razorpayCheckout';

let razorpayScriptPromise;

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existingScript = document.querySelector('script[data-mealmitra-razorpay]');
    const script = existingScript || document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.mealmitraRazorpay = 'true';
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    if (!existingScript) document.body.appendChild(script);
  }).then((loaded) => {
    if (!loaded) razorpayScriptPromise = null;
    return loaded;
  });

  return razorpayScriptPromise;
}

function CheckoutPage() {
  const navigate = useNavigate();

  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('idle');
  const [activeCheckout, setActiveCheckout] = useState(null);
  const [pendingVerification, setPendingVerification] = useState(null);
  const [razorpayOpen, setRazorpayOpen] = useState(false);
  const requestInFlight = useRef(false);
  const verificationInFlight = useRef(false);
  const activeCheckoutRef = useRef(null);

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
    setPaymentMessage('');

    if (pendingVerification) {
      await retryVerification();
      return;
    }
    if (requestInFlight.current) return;

    try {
      requestInFlight.current = true;
      setSubmitting(true);

      if (paymentMethod === 'cod') {
        const response = await createCodOrder(api, address);

        navigate('/order-success', {
          state: { orders: response.data.orders },
        });
        return;
      }

      setPaymentStatus('creating');
      setPaymentMessage('Preparing your secure Razorpay checkout…');
      const fingerprint = await createCheckoutFingerprint(address, items);
      const idempotencyKey = getOrCreateIdempotencyKey(fingerprint);
      const response = await createRazorpayOrder(api, address, idempotencyKey);
      const checkout = response.data;

      if (
        !checkout?.success ||
        !checkout.keyId ||
        !checkout.razorpayOrderId ||
        !Number.isSafeInteger(checkout.amount) ||
        checkout.currency !== 'INR'
      ) {
        throw new Error('The server returned incomplete Razorpay checkout details. Please retry.');
      }

      setActiveCheckout(checkout);
      activeCheckoutRef.current = checkout;
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        throw new Error('Razorpay Checkout could not load. Your checkout is saved; retry to continue.');
      }

      const razorpay = new window.Razorpay(createRazorpayOptions({
        checkout,
        address,
        onSuccess: (payment) => handleRazorpaySuccess(payment),
        onDismiss: () => {
          setRazorpayOpen(false);
          setPaymentStatus('dismissed');
          setPaymentMessage('Payment window closed. No payment was marked successful. You can retry this checkout.');
        },
      }));

      razorpay.on('payment.failed', (event) => handleRazorpayFailure(event, checkout));
      setPaymentStatus('checkout-open');
      setPaymentMessage('Complete payment in the Razorpay window.');
      setRazorpayOpen(true);
      razorpay.open();
    } catch (err) {
      setRazorpayOpen(false);
      setError(paymentErrorMessage(err));
      setPaymentStatus('retryable');
    } finally {
      requestInFlight.current = false;
      setSubmitting(false);
    }
  };

  const verifyPayment = async (payment) => {
    if (verificationInFlight.current) return;
    verificationInFlight.current = true;
    setPaymentStatus('verifying');
    setPaymentMessage('Payment received. Waiting for MealMitra to verify it securely…');
    setError('');

    try {
      const result = await confirmRazorpayPayment(api, activeCheckoutRef.current, payment, () => {});
      setPendingVerification(null);
      setPaymentStatus('verified');
      navigate('/order-success', { state: { orders: result.orders } });
    } catch (verificationError) {
      setPendingVerification(payment);
      setPaymentStatus('verification-needed');
      setError(paymentErrorMessage(verificationError));
      setPaymentMessage('Your order will show as successful only after the server confirms payment. Retry verification below.');
    } finally {
      verificationInFlight.current = false;
    }
  };

  const handleRazorpaySuccess = (payment) => {
    setRazorpayOpen(false);
    setPendingVerification(payment);
    return verifyPayment(payment);
  };

  const handleRazorpayFailure = async (event, checkout) => {
    setRazorpayOpen(false);
    const metadata = event?.error?.metadata || {};
    const paymentId = metadata.payment_id;
    const orderId = metadata.order_id || checkout.razorpayOrderId;
    setPaymentStatus('failed');
    setError(event?.error?.description || 'Razorpay reported that this payment attempt failed.');
    setPaymentMessage('Your order remains unpaid. You can retry using the same checkout.');

    if (paymentId && orderId === checkout.razorpayOrderId) {
      try {
        await api.post('/payments/razorpay/failed', {
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
        });
      } catch {
        // Failure callbacks never mark an order paid; retry remains safe.
      }
    }
  };

  const retryVerification = async () => {
    if (!pendingVerification || verificationInFlight.current) return;
    await verifyPayment(pendingVerification);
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

        {paymentMessage && (
          <p
            role="status"
            aria-live="polite"
            className={`p-3 rounded-lg mb-5 ${paymentStatus === 'verified' ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'}`}
          >
            {paymentMessage}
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
                        disabled={Boolean(activeCheckout || pendingVerification)}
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
                    { value: 'razorpay', label: 'Pay online with Razorpay' },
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
                        disabled={Boolean(activeCheckout || pendingVerification)}
                      />
                      {method.label}
                    </label>
                  ))}
                </div>

                <p className="text-sm text-gray-500 mt-4">
                  Razorpay payments are verified by MealMitra before an order is marked successful.
                </p>
                {activeCheckout && paymentStatus !== 'verified' && (
                  <p className="text-xs text-gray-500 mt-2">
                    Secure checkout total: ₹{(activeCheckout.amount / 100).toFixed(2)} INR
                  </p>
                )}
              </div>
            </div>

            {/* Detailed Order Summary */}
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
                disabled={submitting || verificationInFlight.current || razorpayOpen}
                className="w-full bg-orange-600 hover:bg-orange-700 disabled:bg-gray-400 text-white py-3 rounded-xl font-semibold mt-6 transition"
              >
                {submitting
                  ? 'Preparing checkout...'
                  : pendingVerification
                    ? 'Retry Payment Verification'
                    : paymentMethod === 'cod'
                      ? 'Place COD Order'
                      : activeCheckout && ['dismissed', 'failed', 'retryable'].includes(paymentStatus)
                        ? 'Retry Razorpay Payment'
                        : 'Continue to Razorpay'}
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
