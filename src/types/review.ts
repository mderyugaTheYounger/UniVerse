/** A review as returned by /api/reviews and /api/map-reviews. */
export interface Review {
  review_id: number;
  /** Withheld from other viewers on anonymous reviews. */
  user_id?: number | null;
  target_type: string;
  target_id: string;
  rating: number;
  title: string | null;
  comment: string;
  is_anonymous?: boolean;
  reviewerName?: string;
  /** Set by the server when the viewer wrote this review (covers anonymous ones). */
  is_own?: boolean;
  created_at: string;
  updated_at?: string;
}

/** Average rating and review count for one target. */
export interface ReviewSummary {
  avg_rating: number;
  count: number;
}

/** The fields of an existing review that the edit form starts from. */
export type ReviewFormValues = Pick<Review, 'review_id' | 'rating' | 'title' | 'comment' | 'is_anonymous'>;
