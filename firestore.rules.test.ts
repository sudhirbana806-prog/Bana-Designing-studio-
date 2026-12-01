/**
 * Dirty Dozen Security Adversarial Test Cases for BANA Designing Studio Firestore Rules
 */
export const SECURITY_TEST_CASES = [
  {
    name: '1. Unauthenticated PII Read Trap (Orders)',
    auth: null,
    op: 'get /orders/BANA-1041',
    expect: 'DENY',
  },
  {
    name: '2. Horizontal Escalation (Order List by Another User)',
    auth: { uid: 'customer_b', email: 'other@example.com', email_verified: true },
    op: 'list /orders without owner filter or get /orders/BANA-1041 (owned by customer_a)',
    expect: 'DENY',
  },
  {
    name: '3. Horizontal Escalation (Private Address Profile)',
    auth: { uid: 'customer_b', email: 'other@example.com', email_verified: true },
    op: 'get /users/customer_a/private/info',
    expect: 'DENY',
  },
  {
    name: '4. Privilege Escalation (Customer Creating Own Admin Doc)',
    auth: { uid: 'attacker', email: 'attacker@example.com', email_verified: true },
    op: 'create /admins/attacker',
    expect: 'DENY',
  },
  {
    name: '5. Unverified Admin Email Spoof',
    auth: { uid: 'spoof', email: 'sudhirbana806@gmail.com', email_verified: false },
    op: 'create /products/cur-99 or update /settings/store',
    expect: 'DENY',
  },
  {
    name: '6. Role Self-Promotion on /users/{userId}',
    auth: { uid: 'customer_a', email: 'cust@example.com', email_verified: true },
    op: 'create /users/customer_a with { uid: "customer_a", role: "admin" }',
    expect: 'DENY',
  },
  {
    name: '7. Ownership Hijack on Order Create',
    auth: { uid: 'customer_a', email: 'cust@example.com', email_verified: true },
    op: 'create /orders/BANA-999 with userId: "customer_b"',
    expect: 'DENY',
  },
  {
    name: '8. Catalog Tampering by Customer',
    auth: { uid: 'customer_a', email: 'cust@example.com', email_verified: true },
    op: 'update /products/cur-01 with { basePrice: 1 }',
    expect: 'DENY',
  },
  {
    name: '9. Oversized Unbounded Image Payload on Product Create',
    auth: { uid: 'admin_uid', email: 'sudhirbana806@gmail.com', email_verified: true },
    op: 'create /products/cur-huge with imageUrl.size() == 600000',
    expect: 'DENY',
  },
  {
    name: '10. Missing Required Fields on Booking Create',
    auth: { uid: 'customer_a', email: 'cust@example.com', email_verified: true },
    op: 'create /bookings/BKG-999 missing address or phone',
    expect: 'DENY',
  },
  {
    name: '11. Verified Master Admin Full Legitimate Access',
    auth: { uid: 'master_uid', email: 'sudhirbana806@gmail.com', email_verified: true },
    op: 'create/update /products/cur-01, read/update /orders/BANA-1041, update /settings/store',
    expect: 'ALLOW',
  },
  {
    name: '12. Public Catalog Browsing Before Sign-In',
    auth: null,
    op: 'list /products and get /settings/store',
    expect: 'ALLOW',
  },
];
