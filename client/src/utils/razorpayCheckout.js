const stableValue = (value) => {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, stableValue(value[key])])
    );
  }
  return value;
};

export async function createCheckoutFingerprint(address, cartItems, cryptoApi = globalThis.crypto) {
  if (!cryptoApi?.subtle || !cryptoApi?.getRandomValues) {
    throw new Error('Secure checkout support is unavailable in this browser.');
  }
  const items = (cartItems || []).map((item) => ({
    cartItemId: String(item._id),
    mealId: String(item.meal?._id || item.meal),
    quantity: Number(item.quantity),
    deliveryDate: item.deliveryDate ? new Date(item.deliveryDate).toISOString() : '',
    deliverySlot: item.deliverySlot || '',
    specialInstructions: item.specialInstructions || '',
    priceAtAdd: Number(item.priceAtAdd),
  }));
  const payload = JSON.stringify(stableValue({ address, items }));
  const digest = await cryptoApi.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const randomIdempotencyKey = (cryptoApi) => {
  if (typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  cryptoApi.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export function getOrCreateIdempotencyKey(fingerprint, storage = globalThis.sessionStorage, cryptoApi = globalThis.crypto) {
  const storageKey = `mealmitra:razorpay-checkout:${fingerprint}`;
  const existing = storage.getItem(storageKey);
  if (existing) return existing;
  const key = randomIdempotencyKey(cryptoApi);
  storage.setItem(storageKey, key);
  return key;
}

export function createRazorpayOrder(api, address, idempotencyKey) {
  return api.post(
    '/payments/razorpay/order',
    { deliveryAddress: address, paymentMethod: 'razorpay' },
    { headers: { 'Idempotency-Key': idempotencyKey } }
  );
}

export function createCodOrder(api, address) {
  return api.post('/orders', { deliveryAddress: address, paymentMethod: 'cod' });
}

export async function verifyRazorpayPayment(api, payment) {
  const response = await api.post('/payments/razorpay/verify', {
    razorpay_order_id: payment.razorpay_order_id,
    razorpay_payment_id: payment.razorpay_payment_id,
    razorpay_signature: payment.razorpay_signature,
  });
  if (!response.data?.success || !Array.isArray(response.data.orders) || response.data.orders.length === 0) {
    const error = new Error(response.data?.message || 'The server has not confirmed this payment yet.');
    error.response = response;
    throw error;
  }
  return response.data;
}

export async function confirmRazorpayPayment(api, checkout, payment, onVerified) {
  if (payment.razorpay_order_id !== checkout.razorpayOrderId) {
    throw new Error('The payment callback did not match this checkout.');
  }
  const result = await verifyRazorpayPayment(api, payment);
  onVerified(result);
  return result;
}

export function createRazorpayOptions({ checkout, address, onSuccess, onDismiss }) {
  return {
    key: checkout.keyId,
    amount: checkout.amount,
    currency: checkout.currency,
    name: 'MealMitra',
    description: 'Meal order payment',
    order_id: checkout.razorpayOrderId,
    prefill: { name: address.fullName, contact: address.phone },
    theme: { color: '#ea580c' },
    handler: onSuccess,
    modal: { ondismiss: onDismiss },
  };
}

export function paymentErrorMessage(error) {
  const message = error.response?.data?.message || error.message;
  const status = error.response?.status;
  if (status === 400) return `Checkout details were rejected: ${message || 'Please review your address and cart.'}`;
  if (status === 409) return `Checkout needs your attention: ${message || 'Your cart or checkout changed. Review it and try again.'}`;
  if (!error.response && (error.request || error.code === 'ERR_NETWORK')) {
    return 'The server could not be reached. Your checkout key is saved; retrying will reuse the same checkout.';
  }
  if (!error.response && message) return message;
  return message || 'Payment could not be completed. Please retry.';
}
