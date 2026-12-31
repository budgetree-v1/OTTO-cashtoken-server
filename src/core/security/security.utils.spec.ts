import { escapeHtml, escapeRegex, normalizeIndianMobile } from './security.utils';

describe('security utils', () => {
  it('escapeRegex neutralises regex metacharacters', () => {
    const pattern = new RegExp(escapeRegex('(a+)+$'));
    expect(pattern.test('(a+)+$')).toBe(true);
    expect(pattern.test('aaaa')).toBe(false);
  });

  it('escapeRegex caps length', () => {
    expect(escapeRegex('a'.repeat(1000)).length).toBe(100);
  });

  it('escapeHtml escapes markup', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe(
      '&lt;img src=x onerror=alert(1)&gt;',
    );
  });

  it('normalizeIndianMobile strips country code', () => {
    expect(normalizeIndianMobile('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
  });
});
