import { describe, expect, it } from 'vitest';

import { resolveDateChangeCreditDisplay } from '@/features/guest/trip/lib/dateChangeCreditDisplay';

describe('resolveDateChangeCreditDisplay', () => {
  it('caps moved credit at the new stay total and shows unused credit separately', () => {
    expect(
      resolveDateChangeCreditDisplay({
        carriedPhp: 10000,
        newTotalPhp: 5000,
        voucherAdjustedTotalPhp: 5000,
      })
    ).toEqual({ newStayTotalPhp: 5000, movedCreditPhp: 5000, unusedCreditPhp: 5000 });
  });

  it('uses the voucher-adjusted new total when the voucher lowers the stay total', () => {
    expect(
      resolveDateChangeCreditDisplay({
        carriedPhp: 10000,
        newTotalPhp: 8000,
        voucherAdjustedTotalPhp: 7000,
      })
    ).toEqual({ newStayTotalPhp: 7000, movedCreditPhp: 7000, unusedCreditPhp: 3000 });
  });

  it('returns zero for a missing quote', () => {
    expect(resolveDateChangeCreditDisplay(null)).toEqual({
      newStayTotalPhp: null,
      movedCreditPhp: 0,
      unusedCreditPhp: 0,
    });
  });
});
