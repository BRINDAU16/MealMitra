import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import Order from '../models/Order.js';
import Cart from '../models/Cart.js';
import Meal from '../models/Meal.js';
import User from '../models/User.js';
import PaymentCheckout from '../models/PaymentCheckout.js';
import {
  createRazorpayOrder,
  markRazorpayPaymentFailed,
  setPaymentGatewayFactory,
  validateRazorpayCredentials,
  verifyCheckoutSignature,
  verifyRazorpayPayment,
} from '../controllers/paymentController.js';
import { cancelOrder, getChefOrders, placeOrder, updateOrderStatus } from '../controllers/orderController.js';

const customerId = '507f1f77bcf86cd799439011';
const chefId = '507f191e810c19729de860ea';
const gatewayOrderId = 'order_test123';
const paymentId = 'pay_test123';
const secret = 'test_secret_0123456789';
process.env.NODE_ENV = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_unit123';
process.env.RAZORPAY_KEY_SECRET = secret;
const signature = (orderId = gatewayOrderId, payId = paymentId) =>
  crypto.createHmac('sha256', secret).update(`${orderId}|${payId}`).digest('hex');

const responseRecorder = () => {
  const response = { statusCode: 200, body: null };
  response.status = (code) => { response.statusCode = code; return response; };
  response.json = (body) => { response.body = body; return response; };
  return response;
};

const pendingOrder = (overrides = {}) => ({
  _id: 'order-local-1',
  customer: customerId,
  chef: chefId,
  status: 'pending',
  totalAmount: 50,
  payment: { method: 'razorpay', status: 'pending', gatewayOrderId },
  ...overrides,
});

const requestHeaders = (key = 'checkout-key-001') => ({
  get: (name) => name.toLowerCase() === 'idempotency-key' ? key : undefined,
  headers: { 'idempotency-key': key },
});

const mockCheckoutCart = (t, { extraItem = false } = {}) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const items = [{
    _id: 'cart-item-1',
    meal: { _id: 'meal-1', chef: chefId, name: 'Dal' },
    priceAtAdd: 50,
    quantity: 1,
    deliveryDate: tomorrow.toISOString(),
    deliverySlot: 'Lunch (12pm–2pm)',
  }];
  if (extraItem) items.push({
    _id: 'cart-item-added-later', meal: { _id: 'meal-2', chef: chefId, name: 'Rice' },
    priceAtAdd: 25, quantity: 1, deliveryDate: tomorrow.toISOString(),
    deliverySlot: 'Lunch (12pm–2pm)',
  });
  t.mock.method(Cart, 'findOne', () => ({ populate: async () => ({ items }) }));
  t.mock.method(User, 'findOne', async () => ({
    _id: chefId, role: 'chef', isActive: true,
    chefProfile: { isVerified: true, isAcceptingOrders: true },
  }));
  t.mock.method(Meal, 'findOne', async ({ _id }) => ({
    _id,
    name: _id === 'meal-1' ? 'Dal' : 'Rice',
    chef: chefId,
    effectivePrice: _id === 'meal-1' ? 50 : 25,
    isActive: true,
    isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  return items;
};

const address = () => ({
  fullName: 'A', phone: '9999999999', line1: '1 Main St',
  city: 'Bengaluru', state: 'KA', pincode: '560001',
});

const createPaymentRequest = (key = 'checkout-key-001', overrides = {}) => ({
  ...requestHeaders(key),
  user: { _id: customerId },
  body: { paymentMethod: 'razorpay', deliveryAddress: address(), ...overrides },
});

const setGateway = (payment) => setPaymentGatewayFactory(async () => ({
  payments: { fetch: async () => payment },
}));

const mockReadyCheckout = (t, itemIds = []) => {
  t.mock.method(PaymentCheckout, 'findOne', async () => ({ cartItemIds: itemIds }));
  t.mock.method(Cart, 'updateOne', async () => ({ acknowledged: true }));
};

test('credential validation fails closed and rejects live keys outside production', () => {
  assert.throws(() => validateRazorpayCredentials({ NODE_ENV: 'development' }), /missing or invalid/);
  assert.throws(() => validateRazorpayCredentials({
    NODE_ENV: 'development', RAZORPAY_KEY_ID: 'rzp_live_abc123', RAZORPAY_KEY_SECRET: secret,
  }), /require Razorpay test credentials/);
  assert.throws(() => validateRazorpayCredentials({
    NODE_ENV: 'development', RAZORPAY_KEY_ID: 'rzp_test_abc123', RAZORPAY_KEY_SECRET: 'replace_me_1234567890',
  }), /missing or invalid/);
  assert.equal(validateRazorpayCredentials({
    NODE_ENV: 'development', RAZORPAY_KEY_ID: 'rzp_test_abc123', RAZORPAY_KEY_SECRET: secret,
  }).keyId, 'rzp_test_abc123');
});

test('checkout signature verification accepts only the correct HMAC', () => {
  assert.equal(verifyCheckoutSignature(gatewayOrderId, paymentId, signature(), secret), true);
  assert.equal(verifyCheckoutSignature(gatewayOrderId, paymentId, 'invalid', secret), false);
  assert.equal(verifyCheckoutSignature('other', paymentId, signature(), secret), false);
});

test('Razorpay paid verification checks external order, amount, currency and captured status', async (t) => {
  const cases = [
    [{ order_id: 'wrong', amount: 5000, currency: 'INR', status: 'captured' }, 400],
    [{ order_id: gatewayOrderId, amount: 4999, currency: 'INR', status: 'captured' }, 400],
    [{ order_id: gatewayOrderId, amount: 5000, currency: 'USD', status: 'captured' }, 400],
    [{ order_id: gatewayOrderId, amount: 5000, currency: 'INR', status: 'authorized' }, 400],
  ];
  for (const [payment, expectedStatus] of cases) {
    t.mock.method(Order, 'find', async () => [pendingOrder()]);
    setGateway(payment);
    const res = responseRecorder();
    await verifyRazorpayPayment({
      user: { _id: customerId },
      body: { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature() },
    }, res, (error) => { throw error; });
    assert.equal(res.statusCode, expectedStatus);
    t.mock.reset();
  }
  setPaymentGatewayFactory(null);
});

test('verification scopes local orders to the authenticated customer', async (t) => {
  let query;
  t.mock.method(Order, 'find', async (filter) => { query = filter; return []; });
  setGateway({ order_id: gatewayOrderId, amount: 5000, currency: 'INR', status: 'captured' });
  const res = responseRecorder();
  await verifyRazorpayPayment({
    user: { _id: customerId },
    body: { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature() },
  }, res, (error) => { throw error; });
  assert.equal(String(query.customer), customerId);
  assert.equal(res.statusCode, 404);
  setPaymentGatewayFactory(null);
});

test('successful verification can be safely repeated for the same payment', async (t) => {
  const paid = pendingOrder({ payment: { method: 'razorpay', status: 'paid', gatewayOrderId, transactionId: paymentId } });
  t.mock.method(Order, 'find', async () => [paid]);
  mockReadyCheckout(t);
  const res = responseRecorder();
  await verifyRazorpayPayment({
    user: { _id: customerId },
    body: { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature() },
  }, res, (error) => { throw error; });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
});

test('verification removes only checkout item IDs and repeat verification preserves later cart items', async (t) => {
  const paid = pendingOrder({ payment: { method: 'razorpay', status: 'paid', gatewayOrderId, transactionId: paymentId } });
  let cartItems = ['paid-checkout-item', 'added-after-checkout'];
  t.mock.method(Order, 'find', async () => [paid]);
  t.mock.method(PaymentCheckout, 'findOne', async () => ({ cartItemIds: ['paid-checkout-item'] }));
  t.mock.method(Cart, 'updateOne', async (_filter, update) => {
    const removed = update.$pull.items._id.$in;
    cartItems = cartItems.filter((id) => !removed.includes(id));
    return { acknowledged: true };
  });
  const request = {
    user: { _id: customerId },
    body: { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature() },
  };
  for (let i = 0; i < 2; i += 1) {
    const res = responseRecorder();
    await verifyRazorpayPayment(request, res, (error) => { throw error; });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(cartItems, ['added-after-checkout']);
  }
});

test('failed attempt remains retryable and a later captured attempt can complete payment', async (t) => {
  let state = pendingOrder();
  t.mock.method(Order, 'find', async () => [state]);
  t.mock.method(Order, 'updateMany', async () => {
    state = pendingOrder({ payment: { method: 'razorpay', status: 'paid', gatewayOrderId, transactionId: paymentId } });
    return { modifiedCount: 1 };
  });
  mockReadyCheckout(t);
  setGateway({ order_id: gatewayOrderId, status: 'failed' });
  const failure = responseRecorder();
  await markRazorpayPaymentFailed({
    user: { _id: customerId }, body: { razorpayOrderId: gatewayOrderId, razorpayPaymentId: 'pay_failed' },
  }, failure, (error) => { throw error; });
  assert.equal(failure.body.retryable, true);
  assert.equal(state.payment.status, 'pending');

  setGateway({ order_id: gatewayOrderId, amount: 5000, currency: 'INR', status: 'captured' });
  const success = responseRecorder();
  await verifyRazorpayPayment({
    user: { _id: customerId },
    body: { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature() },
  }, success, (error) => { throw error; });
  assert.equal(success.statusCode, 200);
  setPaymentGatewayFactory(null);
});

test('unpaid Razorpay orders cannot be confirmed and are excluded from chef action lists', async (t) => {
  const unpaid = pendingOrder();
  t.mock.method(Order, 'findById', async () => unpaid);
  let updateAttempted = false;
  t.mock.method(Order, 'findOneAndUpdate', async () => { updateAttempted = true; return unpaid; });
  const res = responseRecorder();
  await updateOrderStatus({ params: { id: unpaid._id }, body: { status: 'confirmed' }, user: { _id: chefId, role: 'chef' } }, res, (error) => { throw error; });
  assert.equal(res.statusCode, 409);
  assert.equal(updateAttempted, false);

  let query;
  t.mock.method(Order, 'find', (filter) => {
    query = filter;
    return { populate: () => ({ sort: async () => [] }) };
  });
  const chefListResponse = responseRecorder();
  await getChefOrders({ user: { _id: chefId } }, chefListResponse, (error) => { throw error; });
  assert.equal(query.$or[1]['payment.status'], 'paid');
});

test('COD order confirmation remains available', async (t) => {
  const cod = pendingOrder({ payment: { method: 'cod', status: 'pending' } });
  t.mock.method(Order, 'findById', async () => cod);
  let updateFilter;
  t.mock.method(Order, 'findOneAndUpdate', async (filter) => { updateFilter = filter; return { ...cod, status: 'confirmed' }; });
  const res = responseRecorder();
  await updateOrderStatus({ params: { id: cod._id }, body: { status: 'confirmed' }, user: { _id: chefId, role: 'chef' } }, res, (error) => { throw error; });
  assert.equal(res.statusCode, 200);
  assert.equal(updateFilter.$or[0]['payment.method'].$ne, 'razorpay');
  assert.equal(updateFilter.$or[1]['payment.status'], 'paid');
});

test('paid Razorpay orders cannot be cancelled without refund handling', async (t) => {
  let saveCalled = false;
  const paidOnlineOrder = {
    ...pendingOrder({ payment: { method: 'razorpay', status: 'paid' } }),
    save: async () => { saveCalled = true; },
  };
  t.mock.method(Order, 'findOne', async () => paidOnlineOrder);
  const res = responseRecorder();

  await cancelOrder(
    { params: { id: paidOnlineOrder._id }, body: {}, user: { _id: customerId } },
    res,
    (error) => { throw error; }
  );

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /refund handling before cancellation/i);
  assert.equal(saveCalled, false);
  assert.equal(paidOnlineOrder.status, 'pending');
});

test('COD cancellation remains available under the existing status rules', async (t) => {
  const codOrder = {
    ...pendingOrder({ payment: { method: 'cod', status: 'pending' }, status: 'confirmed' }),
    save: async function () {},
  };
  t.mock.method(Order, 'findOne', async () => codOrder);
  const res = responseRecorder();

  await cancelOrder(
    { params: { id: codOrder._id }, body: { reason: 'Changed my mind' }, user: { _id: customerId } },
    res,
    (error) => { throw error; }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(codOrder.status, 'cancelled');
  assert.equal(codOrder.cancellationReason, 'Changed my mind');
});

test('legacy order creation succeeds for COD', async (t) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const cart = {
    items: [{
      meal: { _id: 'meal-1', chef: chefId, name: 'Dal' }, priceAtAdd: 50,
      quantity: 1, deliveryDate: tomorrow.toISOString(), deliverySlot: 'Lunch (12pm–2pm)',
    }],
    save: async () => {},
  };
  t.mock.method(Cart, 'findOne', () => ({ populate: async () => cart }));
  t.mock.method(User, 'findOne', async () => ({ role: 'chef', isActive: true, chefProfile: { isVerified: true } }));
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50, isActive: true, isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  let createdDocs;
  t.mock.method(Order, 'create', async (docs) => { createdDocs = docs; return docs; });
  const res = responseRecorder();
  await placeOrder({ body: { paymentMethod: 'cod', deliveryAddress: address() }, user: { _id: customerId } }, res, (error) => { throw error; });
  assert.equal(res.statusCode, 201);
  assert.equal(createdDocs[0].payment.method, 'cod');
  assert.equal(createdDocs[0].payment.status, 'pending');
});

test('legacy order creation rejects every non-COD method before local order creation', async (t) => {
  let createCalled = false;
  t.mock.method(Order, 'create', async () => { createCalled = true; return []; });
  for (const paymentMethod of ['upi', 'card', 'netbanking', 'wallet', 'razorpay', 'crypto']) {
    const res = responseRecorder();
    await placeOrder({ body: { paymentMethod, deliveryAddress: address() }, user: { _id: customerId } }, res, (error) => { throw error; });
    assert.equal(res.statusCode, 400, paymentMethod);
  }
  assert.equal(createCalled, false);
});

test('approved customer-chef capability and legacy chef capability are preserved', async () => {
  const { isApprovedChef } = await import('../middleware/authMiddleware.js');
  assert.equal(isApprovedChef({ role: 'customer', chefProfile: { applicationStatus: 'approved', isVerified: true } }), true);
  assert.equal(isApprovedChef({ role: 'chef', chefProfile: { isVerified: true } }), true);
});

test('approved customer applicants can sell through Razorpay order creation', async (t) => {
  const approvedApplicant = {
    _id: chefId,
    role: 'customer',
    isActive: true,
    chefProfile: { applicationStatus: 'approved', isVerified: true, isAcceptingOrders: true },
  };
  let sellerQuery;
  mockCheckoutCart(t);
  t.mock.method(User, 'findOne', async (filter) => { sellerQuery = filter; return approvedApplicant; });
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50,
    isActive: true, isAvailable: true, availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  t.mock.method(Order, 'create', async (docs) => docs);
  t.mock.method(Order, 'updateMany', async () => ({ modifiedCount: 1 }));
  t.mock.method(Order, 'find', async () => [pendingOrder()]);
  let checkout;
  t.mock.method(PaymentCheckout, 'findById', async () => null);
  t.mock.method(PaymentCheckout, 'create', async (doc) => {
    checkout = { ...doc, save: async () => {} };
    return checkout;
  });
  setPaymentGatewayFactory(async () => ({ orders: {
    create: async ({ amount, currency }) => ({ id: gatewayOrderId, amount, currency }),
    all: async () => ({ items: [] }),
  } }));
  const res = responseRecorder();
  await createRazorpayOrder(createPaymentRequest(), res, (error) => { throw error; });
  assert.equal(sellerQuery.role, undefined);
  assert.equal(res.statusCode, 201);
  assert.equal(checkout.state, 'ready');
  setPaymentGatewayFactory(null);
});

test('same idempotency key and payload reuses the original checkout', async (t) => {
  mockCheckoutCart(t);
  t.mock.method(User, 'findOne', async () => ({ role: 'chef', isActive: true, chefProfile: { isVerified: true } }));
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50, isActive: true, isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  let attempt;
  t.mock.method(PaymentCheckout, 'findById', async () => attempt || null);
  t.mock.method(PaymentCheckout, 'create', async (doc) => {
    attempt = { ...doc, save: async () => {} };
    return attempt;
  });
  t.mock.method(Order, 'create', async () => []);
  t.mock.method(Order, 'updateMany', async () => ({ modifiedCount: 1 }));
  t.mock.method(Order, 'find', async () => [pendingOrder()]);
  let gatewayCreates = 0;
  setPaymentGatewayFactory(async () => ({ orders: { create: async ({ amount, currency }) => {
    gatewayCreates += 1;
    return { id: gatewayOrderId, amount, currency };
  }, all: async () => ({ items: [] }) } }));

  const first = responseRecorder();
  await createRazorpayOrder(createPaymentRequest(), first, (error) => { throw error; });
  const retry = responseRecorder();
  await createRazorpayOrder(createPaymentRequest(), retry, (error) => { throw error; });
  assert.equal(first.statusCode, 201);
  assert.equal(retry.statusCode, 200);
  assert.equal(retry.body.reused, true);
  assert.equal(gatewayCreates, 1);
  setPaymentGatewayFactory(null);
});

test('same idempotency key with changed payload is rejected', async (t) => {
  mockCheckoutCart(t);
  t.mock.method(User, 'findOne', async () => ({ role: 'chef', isActive: true, chefProfile: { isVerified: true } }));
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50, isActive: true, isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  let attempt;
  t.mock.method(PaymentCheckout, 'findById', async () => attempt || null);
  t.mock.method(PaymentCheckout, 'create', async (doc) => {
    attempt = { ...doc, save: async () => {} };
    return attempt;
  });
  t.mock.method(Order, 'create', async () => []);
  t.mock.method(Order, 'updateMany', async () => ({ modifiedCount: 1 }));
  t.mock.method(Order, 'find', async () => [pendingOrder()]);
  let gatewayCreates = 0;
  setPaymentGatewayFactory(async () => ({ orders: { create: async ({ amount, currency }) => {
    gatewayCreates += 1;
    return { id: gatewayOrderId, amount, currency };
  }, all: async () => ({ items: [] }) } }));

  const first = responseRecorder();
  await createRazorpayOrder(createPaymentRequest(), first, (error) => { throw error; });
  const changed = responseRecorder();
  await createRazorpayOrder(createPaymentRequest('checkout-key-001', { deliveryAddress: { ...address(), line1: 'Different address' } }), changed, (error) => { throw error; });
  assert.equal(changed.statusCode, 409);
  assert.equal(gatewayCreates, 1);
  setPaymentGatewayFactory(null);
});

test('retry after a lost gateway response recovers the unique receipt without creating a second gateway order', async (t) => {
  mockCheckoutCart(t);
  t.mock.method(User, 'findOne', async () => ({ role: 'chef', isActive: true, chefProfile: { isVerified: true } }));
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50, isActive: true, isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  let attempt;
  t.mock.method(PaymentCheckout, 'findById', async () => attempt || null);
  t.mock.method(PaymentCheckout, 'create', async (doc) => {
    attempt = { ...doc, save: async () => {} };
    return attempt;
  });
  t.mock.method(Order, 'create', async () => []);
  t.mock.method(Order, 'updateMany', async () => ({ modifiedCount: 1 }));
  t.mock.method(Order, 'find', async () => [pendingOrder()]);
  let gatewayCreateCalls = 0;
  setPaymentGatewayFactory(async () => ({ orders: {
    create: async () => { gatewayCreateCalls += 1; throw new Error('simulated lost gateway response'); },
    all: async ({ receipt }) => ({ items: [{ id: gatewayOrderId, receipt, amount: 5000, currency: 'INR' }] }),
  } }));

  let firstError;
  await createRazorpayOrder(createPaymentRequest(), responseRecorder(), (error) => { firstError = error; });
  assert.match(firstError.message, /lost gateway response/);
  assert.equal(attempt.state, 'creating');
  const retry = responseRecorder();
  await createRazorpayOrder(createPaymentRequest(), retry, (error) => { throw error; });
  assert.equal(retry.statusCode, 200);
  assert.equal(retry.body.razorpayOrderId, gatewayOrderId);
  assert.equal(gatewayCreateCalls, 1);
  assert.equal(attempt.state, 'ready');
  setPaymentGatewayFactory(null);
});

test('concurrent requests with one key create at most one gateway order', async (t) => {
  mockCheckoutCart(t);
  t.mock.method(User, 'findOne', async () => ({ role: 'chef', isActive: true, chefProfile: { isVerified: true } }));
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50, isActive: true, isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  let attempt;
  t.mock.method(PaymentCheckout, 'findById', async () => attempt || null);
  t.mock.method(PaymentCheckout, 'create', async (doc) => {
    if (attempt) {
      const duplicate = new Error('duplicate checkout reservation');
      duplicate.code = 11000;
      throw duplicate;
    }
    attempt = { ...doc, save: async () => {} };
    return attempt;
  });
  let localCreates = 0;
  t.mock.method(Order, 'create', async () => { localCreates += 1; return []; });
  t.mock.method(Order, 'updateMany', async () => ({ modifiedCount: 1 }));
  t.mock.method(Order, 'find', async () => [pendingOrder()]);
  let gatewayCreates = 0;
  setPaymentGatewayFactory(async () => ({ orders: { create: async ({ amount, currency }) => {
    gatewayCreates += 1;
    return { id: gatewayOrderId, amount, currency };
  }, all: async () => ({ items: [] }) } }));

  const responses = [responseRecorder(), responseRecorder()];
  const outcomes = await Promise.all(responses.map((res) => createRazorpayOrder(createPaymentRequest(), res, (error) => { throw error; })));
  assert.equal(gatewayCreates, 1);
  assert.equal(localCreates, 1);
  assert.ok(responses.every((res) => [201, 409].includes(res.statusCode)));
  setPaymentGatewayFactory(null);
});

test('partial local order creation is compensated before creating a gateway order', async (t) => {
  mockCheckoutCart(t);
  t.mock.method(User, 'findOne', async () => ({
    role: 'chef', isActive: true, chefProfile: { isVerified: true, isAcceptingOrders: true },
  }));
  t.mock.method(Meal, 'findOne', async () => ({
    _id: 'meal-1', name: 'Dal', chef: chefId, effectivePrice: 50, isActive: true, isAvailable: true,
    availability: { days: [], slots: ['Lunch (12pm–2pm)'] },
  }));
  let cleanupFilter;
  t.mock.method(Order, 'create', async () => { throw new Error('simulated partial insert'); });
  t.mock.method(Order, 'deleteMany', async (filter) => { cleanupFilter = filter; return { deletedCount: 1 }; });
  let checkout;
  t.mock.method(PaymentCheckout, 'findById', async () => null);
  t.mock.method(PaymentCheckout, 'create', async (doc) => {
    checkout = { ...doc, save: async () => {} };
    return checkout;
  });
  let gatewayOrderCreated = false;
  setPaymentGatewayFactory(async () => ({
    orders: { create: async () => { gatewayOrderCreated = true; throw new Error('should not create gateway order'); } },
  }));
  const res = responseRecorder();
  let forwardedError;
  await createRazorpayOrder(createPaymentRequest(), res, (error) => { forwardedError = error; });
  assert.match(forwardedError.message, /simulated partial insert/);
  assert.equal(cleanupFilter._id.$in.length, 1);
  assert.equal(gatewayOrderCreated, false);
  assert.equal(checkout.state, 'failed');
  setPaymentGatewayFactory(null);
});

test('concurrent verification requests converge on one paid state', async (t) => {
  let state = pendingOrder();
  t.mock.method(Order, 'find', async () => [state]);
  t.mock.method(Order, 'updateMany', async () => {
    if (state.payment.status !== 'pending') return { modifiedCount: 0 };
    state = pendingOrder({ payment: { method: 'razorpay', status: 'paid', gatewayOrderId, transactionId: paymentId } });
    return { modifiedCount: 1 };
  });
  mockReadyCheckout(t);
  setGateway({ order_id: gatewayOrderId, amount: 5000, currency: 'INR', status: 'captured' });
  const makeRequest = () => ({
    user: { _id: customerId },
    body: { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature() },
  });
  const responses = [responseRecorder(), responseRecorder()];
  await Promise.all(responses.map((res) => verifyRazorpayPayment(makeRequest(), res, (error) => { throw error; })));
  assert.deepEqual(responses.map((res) => res.statusCode), [200, 200]);
  assert.equal(state.payment.transactionId, paymentId);
  setPaymentGatewayFactory(null);
});
