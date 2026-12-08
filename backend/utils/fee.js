/**
 * Computes the consultation fee on the server so clients cannot tamper with pricing.
 * Video visits receive a 20% discount, rounded to the nearest rupee.
 */
function calculateFee(consultationFee, visitType) {
  if (visitType === 'video') {
    return Math.round(consultationFee * 0.8);
  }
  return consultationFee;
}

module.exports = calculateFee;
