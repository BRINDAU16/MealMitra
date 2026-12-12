import assert from 'node:assert/strict';
import test from 'node:test';
import User from '../models/User.js';
import {
  approveChefApplication,
  rejectChefApplication,
  submitChefApplication,
  validateChefApplication,
} from '../controllers/chefApplicationController.js';

const applicationBody = {
  kitchenName: 'Asha Kitchen',
  description: 'Fresh home cooked meals made every day.',
  fssaiLicence: '12345678901234',
  cuisineSpecialties: ['South Indian', 'Kerala'],
  serviceAreas: ['560001', '560004'],
};

const responseRecorder = () => {
  const response = { statusCode: 200, body: null };
  response.status = (statusCode) => {
    response.statusCode = statusCode;
    return response;
  };
  response.json = (body) => {
    response.body = body;
    return response;
  };
  return response;
};

test('validates and normalizes chef application input', () => {
  const result = validateChefApplication({
    ...applicationBody,
    kitchenName: '  Asha Kitchen  ',
    serviceAreas: ['560001', ' 560001 '],
  });

  assert.equal(result.error, undefined);
  assert.equal(result.value.kitchenName, 'Asha Kitchen');
  assert.deepEqual(result.value.serviceAreas, ['560001']);
  assert.equal(validateChefApplication(null).error !== undefined, true);
});

test('rejects malformed licence, cuisine, and service area input', () => {
  assert.match(
    validateChefApplication({ ...applicationBody, fssaiLicence: '1234' }).error,
    /FSSAI licence/
  );
  assert.match(
    validateChefApplication({ ...applicationBody, cuisineSpecialties: ['Invalid'] }).error,
    /cuisine specialties/
  );
  assert.match(
    validateChefApplication({ ...applicationBody, serviceAreas: ['123'] }).error,
    /6-digit pincodes/
  );
});

test('submits against the authenticated customer and does not return licence data', async (t) => {
  const customerId = '507f1f77bcf86cd799439011';
  const appliedAt = new Date('2026-01-01T00:00:00.000Z');
  let capturedFilter;
  let capturedUpdate;
  t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    capturedFilter = filter;
    capturedUpdate = update;
    return { chefProfile: { kitchenName: 'Asha Kitchen', appliedAt } };
  });

  const res = responseRecorder();
  await submitChefApplication(
    {
      user: { _id: customerId, role: 'customer' },
      body: { ...applicationBody, userId: '507f191e810c19729de860ea' },
    },
    res,
    (error) => { throw error; }
  );

  assert.equal(String(capturedFilter._id), customerId);
  assert.equal(capturedFilter.role, 'customer');
  assert.deepEqual(capturedFilter['chefProfile.applicationStatus'], {
    $nin: ['pending', 'approved'],
  });
  assert.equal(capturedUpdate.$set['chefProfile.applicationStatus'], 'pending');
  assert.equal(capturedUpdate.$set['chefProfile.isVerified'], false);
  assert.equal(capturedUpdate.$set['chefProfile.isAcceptingOrders'], false);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.application.status, 'pending');
  assert.equal('fssaiLicence' in res.body.application, false);
});

for (const [decision, handler, expectedVerified, expectedAccepting] of [
  ['approval', approveChefApplication, true, true],
  ['rejection', rejectChefApplication, false, false],
]) {
  test(`${decision} updates chef capabilities without changing customer role`, async (t) => {
    let capturedFilter;
    let capturedUpdate;
    const customer = {
      _id: '507f1f77bcf86cd799439011',
      name: 'Asha',
      role: 'customer',
      chefProfile: { applicationStatus: decision === 'approval' ? 'approved' : 'rejected' },
    };
    t.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
      capturedFilter = filter;
      capturedUpdate = update;
      return customer;
    });

    const res = responseRecorder();
    await handler(
      {
        params: { id: customer._id },
        body: decision === 'rejection' ? { note: 'Please provide more details.' } : {},
      },
      res,
      (error) => { throw error; }
    );

    assert.equal(capturedFilter.role, 'customer');
    assert.equal(capturedFilter['chefProfile.applicationStatus'], 'pending');
    assert.equal('role' in capturedUpdate.$set, false);
    assert.equal(capturedUpdate.$set['chefProfile.isVerified'], expectedVerified);
    assert.equal(capturedUpdate.$set['chefProfile.isAcceptingOrders'], expectedAccepting);
    assert.equal(customer.role, 'customer');
    assert.equal(res.statusCode, 200);
  });
}

test('rejection requires a reason and invalid IDs are not queried', async (t) => {
  let queryCalled = false;
  t.mock.method(User, 'findOneAndUpdate', async () => {
    queryCalled = true;
    return null;
  });

  const invalidNoteResponse = responseRecorder();
  await rejectChefApplication(
    { params: { id: '507f1f77bcf86cd799439011' }, body: { note: 'x' } },
    invalidNoteResponse,
    (error) => { throw error; }
  );
  assert.equal(invalidNoteResponse.statusCode, 400);
  assert.equal(queryCalled, false);

  const invalidIdResponse = responseRecorder();
  await approveChefApplication(
    { params: { id: 'not-an-object-id' }, body: {} },
    invalidIdResponse,
    (error) => { throw error; }
  );
  assert.equal(invalidIdResponse.statusCode, 404);
  assert.equal(queryCalled, false);
});
