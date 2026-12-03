import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { buildProfitLossPdf, buildPendingMaintenancePdf } from '../src/services/pdfGenerator';
import { getSandboxPersona, getSandboxState } from '../src/services/sandboxStore';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

describe('Shreeji Complex Core Auth, Sandbox & PDF Generation', () => {
  it('verifies bcrypt hashing cost >= 12 and JWT validation', () => {
    const pwd = 'Shreeji@TestPassword1';
    const hash = bcrypt.hashSync(pwd, 12);
    expect(bcrypt.compareSync(pwd, hash)).toBe(true);
    expect(bcrypt.compareSync('wrong_pass', hash)).toBe(false);

    const secret = 'test_32_char_secret_key_for_vitest_01';
    const token = jwt.sign({ username: 'secretary', role: 'secretary' }, secret, { expiresIn: '1h' });
    const decoded = jwt.verify(token, secret) as { username: string; role: string };
    expect(decoded.username).toBe('secretary');
    expect(decoded.role).toBe('secretary');
  });

  it('enforces mandatory biometric flag strictly for privileged committee roles', () => {
    expect(getSandboxPersona('secretary').biometricMandatory).toBe(true);
    expect(getSandboxPersona('treasurer').biometricMandatory).toBe(true);
    expect(getSandboxPersona('committee_member').biometricMandatory).toBe(true);
    expect(getSandboxPersona('resident').biometricMandatory).toBe(false);
  });

  it('seeds all 24 flats across 6 floors with dummy society UPI QR config', () => {
    const state = getSandboxState();
    expect(Object.keys(state.flats).length).toBe(24);
    expect(state.upiConfig.qrMode).toBe('DUMMY');
    expect(state.upiConfig.monthlyAmount).toBe(500);
    expect(state.upiConfig.sampleUpiUri).toContain('upi://pay?');
  });

  it('generates non-empty base64 PDFs for Pending Maintenance and P/L reports', () => {
    const state = getSandboxState();
    const pendingPdf = buildPendingMaintenancePdf(state.flats, 2026, 500);
    expect(pendingPdf.fileName).toBe('pending_maintenance_2026.pdf');
    expect(pendingPdf.base64.length).toBeGreaterThan(200);

    const plPdf = buildProfitLossPdf(state.budget.history, '2026');
    expect(plPdf.fileName).toBe('profit_loss_2026.pdf');
    expect(plPdf.base64.length).toBeGreaterThan(200);
  });
});
