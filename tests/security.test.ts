import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const security = require('../backend/security');
const { buildOtpEmailHtml, buildReceiptEmailHtml } = require('../backend/emailService');

describe('Backend Security & EHEv1-eBook Countermeasures', () => {
  it('enforces strong password complexity rules', () => {
    expect(security.isStrongPassword('pass')).toBe(false);
    expect(security.isStrongPassword('shreeji2026')).toBe(false);
    expect(security.isStrongPassword('Shreeji2026')).toBe(false);
    expect(security.isStrongPassword('Shreeji@2026')).toBe(true);
  });

  it('escapes HTML/XSS payloads cleanly in email templates', () => {
    const html = buildReceiptEmailHtml({
      flatNumber: '101',
      date: '2026-12-03',
      months: ['Dec'],
      year: 2026,
      amount: 500,
      mode: 'UPI',
      remarks: '<script>alert("xss")</script>',
      utrNumber: '634011223344',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');

    const otpHtml = buildOtpEmailHtml('Test', 'Code <img src=x onerror=alert(1)>', '123456');
    expect(otpHtml).not.toContain('<img');
    expect(otpHtml).toContain('&lt;img');
  });

  it('hashes and constant-time compares OTP codes safely', () => {
    const h1 = security.hashOtp('654321', 'kushshah.ce@gmail.com');
    const h2 = security.hashOtp('654321', 'KUSHSHAH.CE@GMAIL.COM');
    const h3 = security.hashOtp('111111', 'kushshah.ce@gmail.com');
    expect(h1).toBe(h2);
    expect(h1).not.toBe('654321');
    expect(security.timingSafeHexEqual(h1, h2)).toBe(true);
    expect(security.timingSafeHexEqual(h1, h3)).toBe(false);
  });

  it('signs and verifies quantum-proof HS512 JWTs and rejects downgraded HS256 tokens', () => {
    const token = security.signSessionJwt({
      username: 'treasurer_user',
      role: 'treasurer',
      flatNumber: '201',
      fullName: 'Society Treasurer',
    });

    const jwtLib = require('jsonwebtoken');
    const decodedHeader = jwtLib.decode(token, { complete: true }).header;
    expect(decodedHeader.alg).toBe('HS512');
    expect(security.getJwtSecret().length).toBeGreaterThanOrEqual(64);

    const req: Record<string, unknown> = {
      headers: { authorization: `Bearer ${token}` },
      cookies: {},
    };
    const res = {
      status: () => res,
      json: () => res,
    };
    let called = false;
    security.authenticateToken(req, res, () => {
      called = true;
    });
    expect(called).toBe(true);
    expect((req.user as { role: string }).role).toBe('treasurer');
    expect(security.isPrivilegedRole('treasurer')).toBe(true);
    expect(security.isPrivilegedRole('resident')).toBe(false);

    // Ensure HS256 downgrade forgery attempt is rejected strictly
    const downgraded = jwtLib.sign(
      { username: 'treasurer_user', role: 'treasurer' },
      security.getJwtSecret(),
      { algorithm: 'HS256', issuer: 'shreeji-complex-finance' }
    );
    let downgradeCalled = false;
    let statusCode = 0;
    const req2: Record<string, unknown> = { headers: { authorization: `Bearer ${downgraded}` }, cookies: {} };
    const res2 = {
      status: (c: number) => {
        statusCode = c;
        return res2;
      },
      json: () => res2,
    };
    security.authenticateToken(req2, res2, () => {
      downgradeCalled = true;
    });
    expect(downgradeCalled).toBe(false);
    expect(statusCode).toBe(401);
  });
});
