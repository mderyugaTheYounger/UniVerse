import type { PlanTerm } from '../utils/coursePlanPost.ts';

/** A course plan shared to the forum, as returned by /api/course-plans/posts. */
export interface PostedPlan {
  plan_id: number;
  user_id: number;
  title: string;
  description: string | null;
  major_id: string | null;
  is_public: boolean;
  plan_data: PlanTerm[];
  created_at: string;
  updated_at?: string;
  authorName?: string;
  avg_rating?: number | string;
  review_count?: number | string;
}

/** The major fields the plan pickers and labels read. */
export interface MajorSummary {
  major_id: string;
  alpha_code: string;
  title: string;
  type: string;
}

/** The course fields plan views display. */
export interface CourseSummary {
  course_id: string;
  alpha_code: string;
  numeric_code: string;
  title: string;
  credit_hours: number;
}
