import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDonationEligibility,
  filterUsersForAdmin,
  formatUrgentSmsMessage,
  getBloodCompatibility,
  getStockStatus,
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
  toBanglaDigits,
  validateDonorForm,
  validateDonorResponseForm,
  validateRequestForm,
} from './bloodBank';

test('toBanglaDigits converts ASCII digits to Bengali numerals', () => {
  assert.equal(toBanglaDigits(2026), '২০২৬');
  assert.equal(toBanglaDigits('01712'), '০১৭১২');
});

test('phone normalization and Bangladesh phone validation', () => {
  assert.equal(normalizeBangladeshPhone('+88 01712-345678'), '01712345678');
  assert.equal(normalizeBangladeshPhone('০১৭১২৩৪৫৬৭৮'), '01712345678');
  assert.equal(isValidBangladeshPhone('01712345678'), true);
  assert.equal(isValidBangladeshPhone('+8801912345678'), true);
  assert.equal(isValidBangladeshPhone('01212345678'), false);
  assert.equal(isValidBangladeshPhone('12345'), false);
});

test('getBloodCompatibility follows ABO/Rh rules', () => {
  assert.equal(getBloodCompatibility('O-').canDonateTo.length, 8);
  assert.deepEqual(getBloodCompatibility('O-').canReceiveFrom, ['O-']);
  assert.equal(getBloodCompatibility('AB+').canReceiveFrom.length, 8);
  assert.deepEqual(getBloodCompatibility('AB+').canDonateTo, ['AB+']);
});

test('getStockStatus classifies critical, low, and sufficient inventory', () => {
  assert.equal(getStockStatus(0), 'critical');
  assert.equal(getStockStatus(4), 'critical');
  assert.equal(getStockStatus(5), 'low');
  assert.equal(getStockStatus(10), 'low');
  assert.equal(getStockStatus(11), 'sufficient');
});

test('calculateDonationEligibility enforces 90-day safe interval', () => {
  const ref = new Date('2026-12-24T12:00:00Z');
  const recent = calculateDonationEligibility('2026-12-01', ref);
  assert.equal(recent.eligible, false);
  assert.equal(recent.daysRemaining, 67);

  const old = calculateDonationEligibility('2026-08-01', ref);
  assert.equal(old.eligible, true);
  assert.equal(old.daysRemaining, 0);

  const never = calculateDonationEligibility('', ref);
  assert.equal(never.eligible, true);
});

test('validateRequestForm catches missing and invalid fields', () => {
  const emptyErrors = validateRequestForm({
    patientName: '',
    bloodGroup: '',
    bagsNeeded: 0,
    hospital: '',
    location: '',
    district: '',
    phone: '123',
    reason: 'a',
    urgency: 'urgent',
  });
  assert.ok(emptyErrors.patientName);
  assert.ok(emptyErrors.bloodGroup);
  assert.ok(emptyErrors.bagsNeeded);
  assert.ok(emptyErrors.hospital);
  assert.ok(emptyErrors.phone);
  assert.ok(emptyErrors.reason);

  const validErrors = validateRequestForm({
    patientName: 'রহিম উদ্দিন',
    bloodGroup: 'A+',
    bagsNeeded: 2,
    hospital: 'ঢাকা মেডিকেল কলেজ হাসপাতাল',
    location: 'বকশিবাজার',
    district: 'ঢাকা',
    phone: '01712345678',
    reason: 'জরুরি অস্ত্রোপচারের জন্য প্রয়োজন',
    urgency: 'critical',
  });
  assert.equal(Object.keys(validErrors).length, 0);
});

test('validateDonorForm validates required donor fields including age 18-60', () => {
  const bad = validateDonorForm({
    name: 'ক',
    age: 16,
    bloodGroup: '',
    district: '',
    area: '',
    phone: '01112345678',
    lastDonationDate: '',
  });
  assert.ok(bad.name);
  assert.ok(bad.age);
  assert.ok(bad.bloodGroup);
  assert.ok(bad.district);
  assert.ok(bad.area);
  assert.ok(bad.phone);

  const tooOld = validateDonorForm({
    name: 'সফিকুল ইসলাম',
    age: 65,
    bloodGroup: 'B+',
    district: 'ঢাকা',
    area: 'ধানমন্ডি',
    phone: '01712345678',
    lastDonationDate: '',
  });
  assert.ok(tooOld.age);

  const emptyAge = validateDonorForm({
    name: 'সফিকুল ইসলাম',
    age: '',
    bloodGroup: 'B+',
    district: 'ঢাকা',
    area: 'ধানমন্ডি',
    phone: '01712345678',
    lastDonationDate: '',
  });
  assert.ok(emptyAge.age);

  const valid = validateDonorForm({
    name: 'সফিকুল ইসলাম',
    age: 26,
    bloodGroup: 'B+',
    district: 'ঢাকা',
    area: 'ধানমন্ডি',
    phone: '01712345678',
    lastDonationDate: '',
  });
  assert.equal(Object.keys(valid).length, 0);
});

test('validateDonorResponseForm enforces bags, message, and optional shared phone', () => {
  const bad = validateDonorResponseForm({
    bagsOffered: 0,
    message: 'hi',
    phone: '1234',
    sharePhone: true,
  });
  assert.ok(bad.bagsOffered);
  assert.ok(bad.message);
  assert.ok(bad.phone);

  const goodNoPhone = validateDonorResponseForm({
    bagsOffered: 1,
    message: 'আমি আজ বিকেলে হাসপাতালে আসতে পারবো।',
    phone: '',
    sharePhone: false,
  });
  assert.equal(Object.keys(goodNoPhone).length, 0);
});

test('formatUrgentSmsMessage produces concise Bangla alert within 500 chars', () => {
  const msg = formatUrgentSmsMessage({
    bloodGroup: 'O-',
    bagsNeeded: 3,
    hospital: 'স্কয়ার হাসপাতাল',
    location: 'পান্থপথ',
    district: 'ঢাকা',
    urgency: 'critical',
    reason: 'সড়ক দুর্ঘটনায় অতিরিক্ত রক্তক্ষরণ',
  });
  assert.ok(msg.includes('অতি জরুরি রক্তের প্রয়োজন'));
  assert.ok(msg.includes('O-'));
  assert.ok(msg.includes('৩ ব্যাগ'));
  assert.ok(msg.length <= 500);
});

test('filterUsersForAdmin filters users by name, email, blood group, district, or UID', () => {
  const users = [
    { uid: 'u_alpha', displayName: 'রফিকুল ইসলাম', email: 'rafiq@example.com', bloodGroup: 'O+', district: 'ঢাকা' },
    { uid: 'u_beta', displayName: 'সুমাইয়া আক্তার', email: 'sumaiya@example.com', bloodGroup: 'A-', district: 'সিলেট' },
  ];
  assert.equal(filterUsersForAdmin(users, '').length, 2);
  assert.deepEqual(filterUsersForAdmin(users, 'SUM').map((u) => u.uid), ['u_beta']);
  assert.deepEqual(filterUsersForAdmin(users, 'ঢাকা').map((u) => u.uid), ['u_alpha']);
  assert.deepEqual(filterUsersForAdmin(users, 'a-').map((u) => u.uid), ['u_beta']);
  assert.deepEqual(filterUsersForAdmin(users, 'u_alpha').map((u) => u.uid), ['u_alpha']);
  assert.equal(filterUsersForAdmin(users, 'nonexistent').length, 0);
});

