export function validDealCouponTerms(discount: string, budget: string) {
  const percent = Number(discount);
  const amount = Number(budget);
  return discount.trim() !== "" && budget.trim() !== "" &&
    Number.isInteger(percent) && percent >= 1 && percent <= 20 &&
    Number.isInteger(amount) && amount >= 1 && amount <= 1e12;
}
