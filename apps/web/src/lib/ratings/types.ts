export interface TestRatingSummary {
  average: number | null;
  count: number;
  currentUserRating: number | null;
}

export interface RatingAggregate {
  average: number | null;
  count: number;
}

export interface RatingState {
  error?: string;
  success?: string;
}
