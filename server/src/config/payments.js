/**
 * Server-authoritative interview credit packs for Indian campus placements.
 * Prices and credit grants are ALWAYS looked up server-side so clients cannot
 * tamper with amounts or credit counts.
 */
export const CREDIT_PACKAGES = [
  {
    id: 'starter_1',
    name: 'Single Full Mock',
    credits: 1,
    amountInr: 99,
    description: '1 full 3-panelist mock interview + scored PDF report.',
    badge: null,
  },
  {
    id: 'placement_3',
    name: 'Placement Pack',
    credits: 3,
    amountInr: 249,
    description: 'Best for Day-1 prep across Tech, Core & HR rounds (₹83/mock).',
    badge: 'Most Popular',
  },
  {
    id: 'campus_pro_7',
    name: 'Campus Pro',
    credits: 7,
    amountInr: 499,
    description: 'Full season readiness with score trends & whiteboard drills (₹71/mock).',
    badge: 'Best Value',
  },
];

export function getCreditPackageById(packageId) {
  return CREDIT_PACKAGES.find((pkg) => pkg.id === packageId) || null;
}
