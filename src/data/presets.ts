import type {
  BudgetTier,
  FocusCategory,
  GeoCoordinates,
  GroupNoteOption,
  GroupSizeOption,
  WeekendBrief,
  WeekendWindow,
} from '../types/concierge.ts';

export const HERO_PROMENADE_IMAGE =
  '/src/assets/images/hero_neighborhood_promenade_1797271339684.jpg';
export const PARK_CANOPY_IMAGE =
  '/src/assets/images/editorial_park_canopy_1797271339305.jpg';
export const BISTRO_TABLE_IMAGE =
  '/src/assets/images/editorial_bistro_table_1797271341160.jpg';

export interface NeighborhoodPreset {
  label: string;
  city: string;
  coordinates: GeoCoordinates;
}

export const NEIGHBORHOOD_PRESETS: NeighborhoodPreset[] = [
  {
    label: 'Indiranagar, Bangalore',
    city: 'Bangalore',
    coordinates: { latitude: 12.9784, longitude: 77.6408 },
  },
  {
    label: 'Bandra West, Mumbai',
    city: 'Mumbai',
    coordinates: { latitude: 19.0596, longitude: 72.8295 },
  },
  {
    label: 'Hauz Khas, New Delhi',
    city: 'New Delhi',
    coordinates: { latitude: 28.5494, longitude: 77.2001 },
  },
  {
    label: 'Koregaon Park, Pune',
    city: 'Pune',
    coordinates: { latitude: 18.5362, longitude: 73.8940 },
  },
  {
    label: 'Jubilee Hills, Hyderabad',
    city: 'Hyderabad',
    coordinates: { latitude: 17.4326, longitude: 78.4071 },
  },
  {
    label: 'Panaji, Goa',
    city: 'Goa',
    coordinates: { latitude: 15.4909, longitude: 73.8278 },
  },
];

export const GROUP_SIZE_OPTIONS: Array<{
  value: GroupSizeOption;
  label: string;
  short: string;
}> = [
  { value: 'solo', label: 'Solo', short: '1 person' },
  { value: 'couple', label: '2', short: '2 people' },
  { value: 'small', label: '3–5', short: '3–5 people' },
  { value: 'large', label: '6+', short: '6+ people' },
];

export const BUDGET_OPTIONS: Array<{
  value: BudgetTier;
  range: string;
}> = [
  { value: '₹', range: 'Under ₹500 / person' },
  { value: '₹₹', range: '₹500–₹1,500 / person' },
  { value: '₹₹₹', range: '₹1,500–₹3,500 / person' },
  { value: '₹₹₹₹', range: '₹3,500+ / person' },
];

export const FOCUS_CATEGORIES: FocusCategory[] = [
  'Restaurants',
  'Parks & Outdoors',
  'Coffee & Bakeries',
  'Arts & Culture',
  'Evening Drinks',
  'Markets & Shops',
];

export const WEEKEND_WINDOWS: WeekendWindow[] = [
  'Full Weekend',
  'Saturday',
  'Sunday',
  'Morning',
  'Afternoon',
  'Evening',
];

export const GROUP_NOTE_OPTIONS: GroupNoteOption[] = [
  'Walkable only',
  'Outdoor seating',
  'Family friendly',
  'Dog friendly',
];

export const DEFAULT_BRIEF: WeekendBrief = {
  neighborhood: 'Indiranagar, Bangalore',
  coordinates: { latitude: 12.9784, longitude: 77.6408 },
  locationSource: 'preset',
  groupSize: 'couple',
  budget: '₹₹',
  budgetAmount: 1200,
  focuses: ['Restaurants', 'Parks & Outdoors', 'Coffee & Bakeries'],
  window: 'Full Weekend',
  notes: ['Walkable only'],
};

export function budgetAmountToTier(amount: number): BudgetTier {
  if (amount <= 500) return '₹';
  if (amount <= 1500) return '₹₹';
  if (amount <= 3500) return '₹₹₹';
  return '₹₹₹₹';
}

export function budgetTierToDefaultAmount(tier: BudgetTier): number {
  switch (tier) {
    case '₹':
      return 400;
    case '₹₹':
      return 1200;
    case '₹₹₹':
      return 2500;
    case '₹₹₹₹':
      return 4500;
  }
}

export function getBudgetVibeLabel(amount: number): string {
  if (amount <= 500) return 'Pocket';
  if (amount <= 1500) return 'Casual';
  if (amount <= 3500) return 'Upscale';
  return 'Splurge';
}

export function formatBudgetAmount(amount: number): string {
  if (amount >= 5000) return '₹5,000+/person';
  return `₹${amount.toLocaleString('en-IN')}/person`;
}

export interface StarterPrompt {
  id: string;
  kicker: string;
  title: string;
  description: string;
  image?: string;
  imageAlt?: string;
  buildPrompt: (brief: WeekendBrief) => string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'dining-coffee',
    kicker: 'Dining & Cafes',
    title: 'Morning pastry, lunch, and a standout dinner',
    description:
      'Find well-reviewed neighborhood spots matched to your group size and budget.',
    image: BISTRO_TABLE_IMAGE,
    imageAlt: 'Sunlit neighborhood cafe table with coffee and pastry by a tall window',
    buildPrompt: (brief) =>
      `Recommend a standout morning bakery or coffee shop, a relaxed lunch spot, and a memorable dinner restaurant in ${brief.neighborhood || 'my area'} for ${getGroupSummary(brief.groupSize)} on a ${brief.budget} budget. Include why each fits and any reservation tips.`,
  },
  {
    id: 'parks-outdoors',
    kicker: 'Parks & Walks',
    title: 'Green spaces, scenic loops, and nearby coffee',
    description:
      'Pair the best local parks and waterfronts with easy stops along the route.',
    image: PARK_CANOPY_IMAGE,
    imageAlt: 'Quiet urban park promenade lined with mature green trees and stone benches',
    buildPrompt: (brief) =>
      `Suggest the best parks, gardens, or scenic walking routes in or near ${brief.neighborhood || 'my area'} for ${getGroupSummary(brief.groupSize)}, paired with a great coffee or casual lunch spot nearby within a ${brief.budget} budget.`,
  },
  {
    id: 'full-saturday',
    kicker: 'Full-Day Route',
    title: 'A walkable Saturday from 9:30 AM to evening',
    description:
      'Sequenced stops covering coffee, an afternoon activity, a park break, and dinner.',
    buildPrompt: (brief) =>
      `Plan a cohesive, walkable Saturday itinerary in ${brief.neighborhood || 'my area'} for ${getGroupSummary(brief.groupSize)} with a ${brief.budget} budget — from morning coffee through afternoon activities and dinner.`,
  },
  {
    id: 'culture-hidden',
    kicker: 'Local Character',
    title: 'Independent bookshops, galleries, and low-key drinks',
    description:
      'Skip the tourist traps for neighborhood institutions and atmospheric evening spots.',
    buildPrompt: (brief) =>
      `What are the best independent galleries, bookshops, markets, or local cultural activities in ${brief.neighborhood || 'my area'} for ${getGroupSummary(brief.groupSize)}, followed by a relaxed evening drink or snack spot on a ${brief.budget} budget?`,
  },
];

export const REFINEMENT_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'More budget-friendly',
    prompt:
      'Can you suggest more budget-friendly alternatives nearby while keeping the same neighborhood vibe?',
  },
  {
    label: 'Add a nearby park',
    prompt:
      'Add a great nearby park or scenic walk that pairs naturally with the places you just recommended.',
  },
  {
    label: 'Easier for reservations',
    prompt:
      'Which of these are easiest for walk-ins or last-minute reservations for our group size, and what are good backups nearby?',
  },
  {
    label: 'Plan Sunday too',
    prompt:
      'Now suggest a relaxed Sunday morning and afternoon flow in the same area without repeating any spots.',
  },
];

export function getGroupSummary(groupSize: GroupSizeOption): string {
  const match = GROUP_SIZE_OPTIONS.find((opt) => opt.value === groupSize);
  return match ? match.short : '2 people';
}

export function formatBriefSummary(brief: WeekendBrief): string {
  const area = brief.neighborhood.trim() || 'Current location';
  const group = getGroupSummary(brief.groupSize);
  const amount =
    typeof brief.budgetAmount === 'number'
      ? brief.budgetAmount
      : budgetTierToDefaultAmount(brief.budget);
  return `${area} · ${group} · ${formatBudgetAmount(amount)} · ${brief.window}`;
}
