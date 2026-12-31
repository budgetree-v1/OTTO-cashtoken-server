export function calculateGST(
  baseAmount: number,
  gstRate: number = 18,
): { gstAmount: number; totalAmount: number } {
  const gstAmount = parseFloat((baseAmount * (gstRate / 100)).toFixed(2));
  const totalAmount = parseFloat((baseAmount + gstAmount).toFixed(2));
  return { gstAmount, totalAmount };
}

export function calculateQRCharge(
  baseAmount: number,
  gstRate: number = 18,
): number {
  const qrsAmount = parseFloat((baseAmount * gstRate).toFixed(2));
  const totalAmount = parseFloat((10 + qrsAmount).toFixed(2));
  return totalAmount;
}
