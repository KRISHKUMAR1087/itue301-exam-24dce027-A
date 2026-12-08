/**
 * Derives the payable fee for display during render.
 * Video visits get a 20% discount (rounded). Server still computes the authoritative fee.
 */
export function calculateFee(consultationFee, visitType) {
  if (!consultationFee) return 0;
  return visitType === 'video' ? Math.round(consultationFee * 0.8) : consultationFee;
}
