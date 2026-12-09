import assert from 'node:assert/strict';
import test from 'node:test';
import { hasChefAccess, hasCustomerAccess } from '../src/utils/auth.js';

test('approved applicants retain customer access and gain chef access', () => {
  const approvedApplicant = {
    role: 'customer',
    chefProfile: { applicationStatus: 'approved', isVerified: true },
  };

  assert.equal(hasCustomerAccess(approvedApplicant), true);
  assert.equal(hasChefAccess(approvedApplicant), true);
});

test('pending and rejected customers retain customer access without chef access', () => {
  for (const applicationStatus of ['pending', 'rejected']) {
    const applicant = {
      role: 'customer',
      chefProfile: { applicationStatus, isVerified: false },
    };

    assert.equal(hasCustomerAccess(applicant), true);
    assert.equal(hasChefAccess(applicant), false);
  }
});

test('verified legacy chefs retain both capabilities', () => {
  const legacyChef = { role: 'chef', chefProfile: { isVerified: true } };

  assert.equal(hasCustomerAccess(legacyChef), true);
  assert.equal(hasChefAccess(legacyChef), true);
});

test('unverified legacy chefs do not gain either capability', () => {
  const legacyChef = { role: 'chef', chefProfile: { isVerified: false } };

  assert.equal(hasCustomerAccess(legacyChef), false);
  assert.equal(hasChefAccess(legacyChef), false);
});
