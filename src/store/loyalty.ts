export function maximumRedeemablePoints(
  balance: number,
  subtotal: number,
  pointsPerDollarOff: number,
  maximumDiscountPercent: number,
): number {
  if (
    !Number.isFinite(balance) ||
    !Number.isFinite(subtotal) ||
    !Number.isFinite(pointsPerDollarOff) ||
    !Number.isFinite(maximumDiscountPercent) ||
    balance <= 0 ||
    subtotal <= 0 ||
    pointsPerDollarOff <= 0 ||
    maximumDiscountPercent <= 0
  ) {
    return 0;
  }

  const balanceLimit = Math.floor(balance);
  const orderLimit = Math.floor(
    subtotal * pointsPerDollarOff * maximumDiscountPercent / 100 + Number.EPSILON,
  );
  return Math.max(0, Math.min(balanceLimit, orderLimit));
}

export function loyaltyDiscount(points: number, pointsPerDollarOff: number): number {
  if (
    !Number.isSafeInteger(points) ||
    points <= 0 ||
    !Number.isFinite(pointsPerDollarOff) ||
    pointsPerDollarOff <= 0
  ) {
    return 0;
  }

  return Math.round(points / pointsPerDollarOff * 100) / 100;
}
