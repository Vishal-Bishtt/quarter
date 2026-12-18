export type GroupSizeOption = 'solo' | 'couple' | 'small' | 'large';

export type BudgetTier = '₹' | '₹₹' | '₹₹₹' | '₹₹₹₹';

export type ThemeMode = 'light' | 'dark';

export type FocusCategory =
  | 'Restaurants'
  | 'Parks & Outdoors'
  | 'Coffee & Bakeries'
  | 'Arts & Culture'
  | 'Evening Drinks'
  | 'Markets & Shops';

export type WeekendWindow =
  | 'Full Weekend'
  | 'Saturday'
  | 'Sunday'
  | 'Morning'
  | 'Afternoon'
  | 'Evening';

export type GroupNoteOption =
  | 'Walkable only'
  | 'Outdoor seating'
  | 'Family friendly'
  | 'Dog friendly';

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
}

export interface WeekendBrief {
  neighborhood: string;
  coordinates: GeoCoordinates | null;
  locationSource: 'manual' | 'gps' | 'preset';
  groupSize: GroupSizeOption;
  budget: BudgetTier;
  budgetAmount?: number;
  focuses: FocusCategory[];
  window: WeekendWindow;
  notes: GroupNoteOption[];
}

export interface ReviewSnippet {
  text: string;
  uri?: string;
  author?: string;
}

export interface GroundedPlace {
  id: string;
  title: string;
  uri: string;
  placeId?: string;
  imageUrl?: string;
  address?: string;
  rating?: number;
  coordinates?: GeoCoordinates;
  reviewSnippets: ReviewSnippet[];
}

export interface NeighborhoodPhotoItem {
  imageUrl: string;
  placeName: string;
  mapsUri: string;
}

export interface NeighborhoodPhotosResponse {
  source: 'google_maps' | 'wikimedia' | 'fallback';
  hero: NeighborhoodPhotoItem | null;
  dining: NeighborhoodPhotoItem | null;
  parks: NeighborhoodPhotoItem | null;
}

export type ConciergeProvider = 'groq';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  briefSummary?: string;
  places?: GroundedPlace[];
  provider?: ConciergeProvider;
  error?: boolean;
}

export type PlanDay = 'Saturday' | 'Sunday';
export type PlanSlot = 'Morning' | 'Afternoon' | 'Evening';

export interface ItineraryItem {
  id: string;
  placeId?: string;
  title: string;
  uri: string;
  day: PlanDay;
  slot: PlanSlot;
  note: string;
  snippet?: string;
  coordinates?: GeoCoordinates;
  estimatedCost?: number;
  addedAt: string;
}

export interface GroqModelOption {
  id: string;
  label: string;
}

export interface ConciergeConfigResponse {
  provider: ConciergeProvider | 'unconfigured';
  defaultModel: string;
  models: GroqModelOption[];
}

export interface ConciergeChatRequest {
  message: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  brief: WeekendBrief;
  savedPlaces: Array<{ title: string; day: PlanDay; slot: PlanSlot }>;
  model?: string;
  weatherSummary?: string;
}

export interface WeekendWeatherDay {
  label: 'Saturday' | 'Sunday';
  date: string;
  tempMaxC: number;
  tempMinC: number;
  rainChance: number;
  condition: string;
  icon: 'sun' | 'cloud' | 'rain' | 'storm';
}

export interface WeekendWeatherResponse {
  locationLabel: string;
  days: WeekendWeatherDay[];
  summary: string;
}

export interface SharedPlanRecord {
  id: string;
  authorName: string;
  title: string;
  neighborhood: string;
  budget: BudgetTier;
  groupSize: GroupSizeOption;
  items: ItineraryItem[];
  createdAt: string;
}

export interface RateLimitInfo {
  limit: number;
  used: number;
  remaining: number;
  resetAt: number | null;
}

export interface ChatSessionRecord {
  id: string;
  userId: string;
  title: string;
  briefSummary: string;
  messages: ChatMessage[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ConciergeChatResponse {
  text: string;
  places: GroundedPlace[];
  provider?: ConciergeProvider;
  model?: string;
  rateLimit?: RateLimitInfo;
  error?: string;
}
