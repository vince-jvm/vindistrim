import { describe, it, expect } from 'vitest';
import {
  CURRENCIES,
  USD_RATES,
  normalizeCurrencyCode,
  convertMinorUnits,
  formatMinorUnits,
} from './currency';

describe('currency.ts', () => {
  describe('CURRENCIES', () => {
    it('should contain exactly 12 currencies', () => {
      expect(CURRENCIES.length).toBe(12);
    });

    it('should have required properties for each currency', () => {
      CURRENCIES.forEach((currency) => {
        expect(currency).toHaveProperty('code');
        expect(currency).toHaveProperty('symbol');
        expect(currency).toHaveProperty('name');
        expect(currency).toHaveProperty('minorUnit');
        expect(typeof currency.code).toBe('string');
        expect(typeof currency.symbol).toBe('string');
        expect(typeof currency.minorUnit).toBe('number');
      });
    });

    it('should include common African currencies', () => {
      const codes = CURRENCIES.map((c) => c.code);
      expect(codes).toContain('ZMW');
      expect(codes).toContain('ZAR');
      expect(codes).toContain('KES');
      expect(codes).toContain('NGN');
    });
  });

  describe('USD_RATES', () => {
    it('should have a rate of 1 for USD', () => {
      expect(USD_RATES['USD']).toBe(1);
    });

    it('should contain rates for all currencies', () => {
      CURRENCIES.forEach((currency) => {
        expect(USD_RATES).toHaveProperty(currency.code);
        expect(USD_RATES[currency.code]).toBeGreaterThan(0);
      });
    });
  });

  describe('normalizeCurrencyCode', () => {
    it('should convert legacy ZR to ZAR', () => {
      expect(normalizeCurrencyCode('ZR')).toBe('ZAR');
    });

    it('should convert legacy EURO to EUR', () => {
      expect(normalizeCurrencyCode('EURO')).toBe('EUR');
    });

    it('should preserve canonical codes', () => {
      expect(normalizeCurrencyCode('USD')).toBe('USD');
      expect(normalizeCurrencyCode('ZMW')).toBe('ZMW');
      expect(normalizeCurrencyCode('EUR')).toBe('EUR');
    });

    it('should default to USD for null/undefined', () => {
      expect(normalizeCurrencyCode(null)).toBe('USD');
      expect(normalizeCurrencyCode(undefined)).toBe('USD');
    });

    it('should be case-insensitive', () => {
      expect(normalizeCurrencyCode('usd')).toBe('USD');
      expect(normalizeCurrencyCode('zmw')).toBe('ZMW');
    });

    it('should trim whitespace', () => {
      expect(normalizeCurrencyCode('  USD  ')).toBe('USD');
    });
  });

  describe('convertMinorUnits', () => {
    it('should convert USD to ZMW with known rates', () => {
      // 100 cents USD = 100 minor units
      // At rate USD:ZMW = 1:28.5, expect ~2850 ZMW minor units
      const result = convertMinorUnits(10000, 'USD', 'ZMW'); // $100
      expect(result).toBeGreaterThan(200000); // expect K2000+
      expect(result).toBeLessThan(300000); // sanity check
    });

    it('should handle same-currency conversion (no-op)', () => {
      expect(convertMinorUnits(12345, 'USD', 'USD')).toBe(12345);
      expect(convertMinorUnits(54321, 'ZMW', 'ZMW')).toBe(54321);
    });

    it('should preserve minor units precision through conversion', () => {
      // Convert 123 cents USD to ZMW and back
      const toZmw = convertMinorUnits(123, 'USD', 'ZMW');
      const backToUsd = convertMinorUnits(toZmw, 'ZMW', 'USD');
      // Should be close to original (rounding tolerance)
      expect(Math.abs(backToUsd - 123)).toBeLessThan(2);
    });

    it('should round to nearest minor unit (no decimals)', () => {
      const result = convertMinorUnits(10000, 'USD', 'ZMW');
      expect(Number.isInteger(result)).toBe(true);
    });

    it('should handle zero amounts', () => {
      expect(convertMinorUnits(0, 'USD', 'ZMW')).toBe(0);
    });

    it('should handle negative amounts (for adjustments)', () => {
      const result = convertMinorUnits(-10000, 'USD', 'ZMW');
      expect(result).toBeLessThan(0);
    });

    it('should work with legacy currency codes', () => {
      // ZR should be treated as ZAR
      const result = convertMinorUnits(10000, 'USD', 'ZR');
      expect(result).toBeGreaterThan(0);
    });
  });

  describe('formatMinorUnits', () => {
    it('should format USD correctly', () => {
      const result = formatMinorUnits(12345, 'USD');
      expect(result).toMatch(/^\$\d+\.\d{2}$/);
      expect(result).toBe('$123.45');
    });

    it('should format ZMW correctly', () => {
      const result = formatMinorUnits(12345, 'ZMW');
      expect(result).toMatch(/^K\d+\.\d{2}$/);
      expect(result).toBe('K123.45');
    });

    it('should format EUR correctly', () => {
      const result = formatMinorUnits(12345, 'EUR');
      expect(result).toMatch(/^€\d+\.\d{2}$/);
      expect(result).toBe('€123.45');
    });

    it('should handle zero amounts', () => {
      expect(formatMinorUnits(0, 'USD')).toBe('$0.00');
      expect(formatMinorUnits(0, 'ZMW')).toBe('K0.00');
    });

    it('should handle large amounts', () => {
      const result = formatMinorUnits(9999999, 'USD');
      expect(result).toBe('$99999.99');
    });

    it('should default to USD for unknown currency', () => {
      const result = formatMinorUnits(12345, 'XXX');
      expect(result).toMatch(/^\$\d+\.\d{2}$/);
    });

    it('should normalize legacy currency codes', () => {
      // EURO should be treated as EUR
      const result = formatMinorUnits(12345, 'EURO');
      expect(result).toMatch(/^€\d+\.\d{2}$/);
    });
  });

  describe('Integration scenarios', () => {
    it('should convert and format a multi-store order', () => {
      // Store 1: USD $99.99
      const store1Usd = 9999;
      const store1Formatted = formatMinorUnits(store1Usd, 'USD');
      expect(store1Formatted).toBe('$99.99');

      // Store 2: convert USD to ZMW and format
      const store2Zmw = convertMinorUnits(store1Usd, 'USD', 'ZMW');
      const store2Formatted = formatMinorUnits(store2Zmw, 'ZMW');
      expect(store2Formatted).toMatch(/^K\d+\.\d{2}$/);

      // Both should represent the same value in different currencies
      expect(store1Usd).toBeLessThan(store2Zmw); // ZMW is larger numerically
    });

    it('should maintain consistency across format/convert/format cycles', () => {
      const originalUsd = 5000; // $50.00
      const formatted1 = formatMinorUnits(originalUsd, 'USD');

      // Convert to ZMW and back
      const zmw = convertMinorUnits(originalUsd, 'USD', 'ZMW');
      const usdAgain = convertMinorUnits(zmw, 'ZMW', 'USD');
      const formatted2 = formatMinorUnits(usdAgain, 'USD');

      // Should be very close (rounding tolerance)
      expect(formatted1).toBe('$50.00');
      expect(formatted2).toBe('$50.00');
    });
  });
});
