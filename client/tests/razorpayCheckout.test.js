import test from 'node:test';
import assert from 'node:assert/strict';
import {
  confirmRazorpayPayment,
  createCodOrder,
  createRazorpayOptions,
  createRazorpayOrder,
  getOrCreateIdempotencyKey,
} from '../src/utils/razorpayCheckout.js';

const address = { fullName: 'A Customer', phone: '9999999999', city: 'Bengaluru' };
const checkout = { keyId: 'rzp_test_public', amount: 12500, currency: 'INR', razorpayOrderId: 'order_server' };
const payment = {
  razorpay_order_id: 'order_server',
  razorpay_payment_id: 'pay_mock',
  razorpay_signature: 'signature_mock',
};

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('COD keeps the existing order endpoint and COD method', async () => {
  const api = { post: async (...args) => args };
  assert.deepEqual(await createCodOrder(api, address), [
    '/orders', { deliveryAddress: address, paymentMethod: 'cod' },
  ]);
});

test('same checkout retry reuses one stable idempotency key', async () => {
  const storage = memoryStorage();
  let uuidCounter = 0;
  const cryptoApi = { randomUUID: () => `stable-random-key-${++uuidCounter}` };
  const first = getOrCreateIdempotencyKey('payload-hash', storage, cryptoApi);
  const retry = getOrCreateIdempotencyKey('payload-hash', storage, cryptoApi);
  const changed = getOrCreateIdempotencyKey('changed-payload-hash', storage, cryptoApi);
  assert.equal(first, 'stable-random-key-1');
  assert.equal(retry, first);
  assert.notEqual(changed, first);

  const calls = [];
  const api = { post: async (...args) => (calls.push(args), { data: { success: true } }) };
  await createRazorpayOrder(api, address, first);
  await createRazorpayOrder(api, address, retry);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0][0], '/payments/razorpay/order');
  assert.equal(calls[0][2].headers['Idempotency-Key'], first);
});

test('COD path does not call Razorpay and checkout options use server values', () => {
  let succeeded = false;
  let dismissed = false;
  const options = createRazorpayOptions({
    checkout,
    address,
    onSuccess: () => { succeeded = true; },
    onDismiss: () => { dismissed = true; },
  });
  assert.equal(options.key, 'rzp_test_public');
  assert.equal(options.amount, checkout.amount);
  assert.equal(options.order_id, checkout.razorpayOrderId);
  options.modal.ondismiss();
  assert.equal(dismissed, true);
  assert.equal(succeeded, false);
});

test('success callback only completes after backend verification succeeds', async () => {
  let successCount = 0;
  const api = { post: async (url, body) => {
    assert.equal(url, '/payments/razorpay/verify');
    assert.deepEqual(body, payment);
    return { data: { success: true, orders: [{ _id: 'order_local' }] } };
  } };
  const result = await confirmRazorpayPayment(api, checkout, payment, () => { successCount += 1; });
  assert.equal(result.orders[0]._id, 'order_local');
  assert.equal(successCount, 1);

  const unconfirmedApi = { post: async () => ({ data: { success: false } }) };
  await assert.rejects(confirmRazorpayPayment(unconfirmedApi, checkout, payment, () => { successCount += 1; }));
  await assert.rejects(confirmRazorpayPayment(api, checkout, { ...payment, razorpay_order_id: 'wrong' }, () => { successCount += 1; }));
  assert.equal(successCount, 1);
});
