/** Display caps for the guest reschedule review rows. */
export function resolveDateChangeCreditDisplay(
  quote: {
    carriedPhp: number;
    newTotalPhp: number | null;
    voucherAdjustedTotalPhp?: number | null;
  } | null
): {
  newStayTotalPhp: number | null;
  movedCreditPhp: number;
  unusedCreditPhp: number;
} {
  if (!quote) return { newStayTotalPhp: null, movedCreditPhp: 0, unusedCreditPhp: 0 };
  const carried = Math.max(0, quote.carriedPhp);
  const newStayTotalPhp = quote.voucherAdjustedTotalPhp ?? quote.newTotalPhp;
  const movedCreditPhp =
    newStayTotalPhp == null ? carried : Math.min(carried, Math.max(0, newStayTotalPhp));
  return {
    newStayTotalPhp,
    movedCreditPhp,
    unusedCreditPhp: Math.max(0, carried - movedCreditPhp),
  };
}
