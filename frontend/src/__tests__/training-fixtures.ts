import type { Role, User } from "@/types";

export function makeTrainingUser(role: Role, learnerId: string | null = null): User {
  return {
    id: `u-${role}`, email: `${role}@firstgear.local`, full_name: `${role} user`,
    role, is_active: true, learner_id: learnerId, created_at: "", updated_at: "",
  };
}

export const progress = {
  learner: { id: "l1", learner_code: "LRN-0001", full_name: "Anjali Menon", status: "active" },
  course: { id: "c1", name: "Car Learner", vehicle_type: "car" },
  enrollment: {
    id: "en1", status: "confirmed", total_lessons: 15, completed_lessons: 6,
    upcoming_lessons: 2, remaining_lessons: 7, cancelled_lessons: 1,
    no_show_lessons: 0, extra_lessons: 1, lesson_completion_percentage: 40,
    basis: "6 completed of 15 included lessons in the current enrollment.",
  },
  skills: {
    applicable: 20, assessed: 12, competent: 5, requiring_improvement: 3,
    not_assessed: 8, skill_progress_percentage: 60, average_current_rating: 3.4,
    basis: "12 of 20 applicable car skills have a current rating.",
  },
  theory: {
    attempts: 3, highest_score_percentage: 80, latest_score_percentage: 73.3,
    average_score_percentage: 66.7, latest_attempt_at: "2026-12-18T10:00:00Z",
    basis: "3 submitted internal practice attempts.",
  },
  readiness: {
    status: "almost_ready", assessed_at: "2026-12-17T10:00:00Z",
    instructor_name: "Priya Nair", remarks: "Nearly there; polish parking.",
  },
  latest_feedback: {
    id: "f1", booking_id: "b1", learner_name: "Anjali Menon",
    instructor_name: "Priya Nair", lesson_date: "2026-12-16T04:30:00Z",
    lesson_outcome: "good", recommendation: "practise_specific",
    strengths: "Smooth gear changes", improvement_areas: "Mirror checks",
    instructor_comments: "Good progress overall.",
  },
  recommendations: [{
    id: "r1", learner_id: "l1", enrollment_id: "en1", instructor_id: "i1",
    driving_skill_id: null, related_feedback_id: "f1",
    recommendation_text: "Practise parallel parking each lesson",
    priority: "high", review_status: "pending", reviewed_at: null,
    reviewed_by: null, created_by: "u-instructor",
    created_at: "2026-12-16T06:00:00Z", updated_at: "2026-12-16T06:00:00Z",
    instructor_name: "Priya Nair",
  }],
  charts: {
    skill_trend: [
      { date: "2026-12-01T00:00:00Z", average_rating: 2.5 },
      { date: "2026-12-15T00:00:00Z", average_rating: 3.4 },
    ],
    theory_trend: [
      { date: "2026-12-10T00:00:00Z", score_percentage: 53.3, test_title: "Traffic Signs & Rules Practice" },
      { date: "2026-12-18T00:00:00Z", score_percentage: 73.3, test_title: "Traffic Signs & Rules Practice" },
    ],
    lesson_activity: [
      { month: "2026-11", completed: 2 },
      { month: "2026-12", completed: 4 },
    ],
  },
};

export const lessonItem = {
  booking_id: "b1", booking_code: "BKG-0001", learner_id: "l1",
  learner_name: "Anjali Menon", instructor_id: "i1", instructor_name: "Priya Nair",
  vehicle_id: "v1", vehicle_registration: "KL 39 A 1234", course_id: "c1",
  course_name: "Car Learner", enrollment_id: "en1",
  start_datetime: "2026-12-16T04:30:00Z", end_datetime: "2026-12-16T05:30:00Z",
  lesson_duration_minutes: 60, lesson_type: "included", booking_status: "completed",
  report_status: "submitted", feedback_id: "f1",
};
export const pendingLessonItem = {
  ...lessonItem, booking_id: "b2", booking_code: "BKG-0002",
  start_datetime: "2026-12-18T04:30:00Z", report_status: "pending", feedback_id: null,
};

export const feedback = {
  id: "f1", booking_id: "b1", learner_id: "l1", instructor_id: "i1",
  enrollment_id: "en1", lesson_objective: "Junction handling",
  skills_practised: ["Mirror usage", "Clutch control"],
  strengths: "Smooth gear changes", improvement_areas: "Mirror checks",
  observed_difficulties: "Hesitates at roundabouts",
  instructor_comments: "Good progress overall.",
  instructor_private_notes: "Parent asked about test date.",
  next_steps: "Parking practice", lesson_outcome: "good",
  recommendation: "practise_specific", report_status: "submitted",
  is_corrected: false, revision_count: 0, submitted_at: "2026-12-16T06:00:00Z",
  created_by: "u-instructor", updated_by: "u-instructor",
  created_at: "2026-12-16T06:00:00Z", updated_at: "2026-12-16T06:00:00Z",
  learner_name: "Anjali Menon", instructor_name: "Priya Nair",
  booking_code: "BKG-0001", lesson_date: "2026-12-16T04:30:00Z",
  course_name: "Car Learner", vehicle_registration: "KL 39 A 1234",
};

export const learnerSkills = {
  vehicle_type: "car",
  categories: [{
    id: "cat1", name: "Vehicle Control", description: null, vehicle_type: "car",
    course_id: null, is_active: true, display_order: 1,
    skills: [
      {
        id: "sk1", category_id: "cat1", name: "Brake control", description: null,
        is_essential: true, is_active: true, display_order: 1,
        current_rating: 4, current_observation: "Smooth stops",
        last_assessed_at: "2026-12-16T05:30:00Z", last_instructor_name: "Priya Nair",
        assessment_count: 3, previous_rating: 3, trend: "improved",
      },
      {
        id: "sk2", category_id: "cat1", name: "Mirror usage", description: null,
        is_essential: true, is_active: true, display_order: 2,
        current_rating: 2, current_observation: "Forgets before turns",
        last_assessed_at: "2026-12-16T05:30:00Z", last_instructor_name: "Priya Nair",
        assessment_count: 2, previous_rating: 3, trend: "declined",
      },
      {
        id: "sk3", category_id: "cat1", name: "Parallel parking", description: null,
        is_essential: false, is_active: true, display_order: 3,
        current_rating: null, current_observation: null, last_assessed_at: null,
        last_instructor_name: null, assessment_count: 0, previous_rating: null,
        trend: "not_assessed",
      },
    ],
  }],
  summary: {
    applicable_skills: 3, assessed_skills: 2, competent_skills: 1,
    requiring_improvement: 1, not_assessed: 1,
  },
};

export const theoryHistory = {
  summary: {
    attempts: 3, highest: 80, latest: 73.3, average: 66.7,
    category_performance: [
      { category_name: "Traffic Signs", total: 20, correct: 15 },
      { category_name: "Traffic Rules", total: 25, correct: 16 },
    ],
  },
  items: [{
    attempt_id: "a1", practice_test_id: "t1", test_title: "Traffic Signs & Rules Practice",
    learner_id: "l1", started_at: "2026-12-18T09:40:00Z",
    submitted_at: "2026-12-18T10:00:00Z", total_questions: 15,
    correct_answers: 11, incorrect_answers: 3, unanswered_questions: 1,
    score_percentage: 73.3, passing_percentage: 60,
    result_status: "passed", attempt_status: "submitted",
  }],
  total: 1, page: 1, page_size: 20,
};

export const readiness = {
  current: {
    id: "ra1", learner_id: "l1", enrollment_id: "en1", instructor_id: "i1",
    assessment_date: "2026-12-17T10:00:00Z",
    practical_training_status: "6 of 15 lessons done",
    skill_assessment_summary: "Most essential skills competent",
    theory_performance_summary: "Best practice score 80%",
    safety_observations: "Consistent mirror and blind-spot checks",
    additional_practice_requirements: "Parking practice",
    readiness_status: "almost_ready", instructor_remarks: "Nearly there; polish parking.",
    instructor_name: "Priya Nair", created_at: "2026-12-17T10:00:00Z",
  },
  history: [],
  criteria: {
    lessons_completed: 6, lessons_total: 15, essential_skills_total: 8,
    essential_skills_competent: 6,
    essential_skills_not_assessed: ["Hazard identification"],
    skills_requiring_improvement: ["Mirror usage"],
    theory_attempts: 3, theory_best_score_percentage: 80,
    theory_latest_score_percentage: 73.3,
  },
};

export const staffDashboard = {
  active_learners_in_training: 24, completed_lessons_total: 180,
  pending_reports: 4, learners_requiring_improvement: 6,
  pending_skill_assessments: 3, learners_awaiting_readiness: 9,
  recent_theory_attempts: [{
    attempt_id: "a1", learner_id: "l1", learner_name: "Anjali Menon",
    test_title: "Traffic Signs & Rules Practice", score_percentage: 73.3,
    result_status: "passed", submitted_at: "2026-12-18T10:00:00Z",
  }],
  recent_feedback: [progress.latest_feedback],
};

export const instructorDashboard = {
  assigned_learners_count: 8, completed_lessons_count: 42, pending_reports_count: 1,
  pending_feedback: [pendingLessonItem],
  learners_requiring_attention: [{
    learner_id: "l1", learner_name: "Anjali Menon",
    reason: "Mirror usage rated 2/5",
  }],
  recent_reports: [progress.latest_feedback],
};

export const instructorLearner = {
  learner_id: "l1", learner_code: "LRN-0001", full_name: "Anjali Menon",
  course_name: "Car Learner", completed_lessons: 6, remaining_lessons: 7,
  latest_lesson_at: "2026-12-18T04:30:00Z", latest_feedback_at: "2026-12-16T06:00:00Z",
  skills_requiring_attention_count: 1, latest_theory_score_percentage: 73.3,
  readiness_status: "almost_ready",
};

export const practiceTest = {
  id: "t1", title: "Traffic Signs & Rules Practice",
  description: "Internal practice test — not an official RTO exam.",
  duration_minutes: 20, question_count: 15, passing_percentage: 60,
  difficulty_level: null, category_ids: ["tc1", "tc2"],
  randomize_questions: true, show_explanations: true, is_active: true,
  available_questions: 24, my_attempts: 2,
  my_best_score_percentage: 80, my_latest_score_percentage: 73.3,
};

export const theoryCategories = [
  { id: "tc1", name: "Traffic Signs", description: null, display_order: 1, is_active: true },
  { id: "tc2", name: "Traffic Rules", description: null, display_order: 2, is_active: true },
  { id: "tc3", name: "Driving Knowledge", description: null, display_order: 3, is_active: true },
];

export const startPayload = {
  attempt_id: "a9",
  test: { id: "t1", title: "Traffic Signs & Rules Practice", duration_minutes: 20, passing_percentage: 60, question_count: 2 },
  started_at: "2026-12-19T10:00:00Z",
  expires_at: new Date(Date.now() + 20 * 60_000).toISOString(),
  questions: [
    {
      question_id: "q1", question_text: "What does a red traffic light mean?",
      question_image_url: null, category_name: "Traffic Signs", display_order: 1,
      options: [
        { option_id: "o1", option_text: "Stop" },
        { option_id: "o2", option_text: "Go faster" },
      ],
    },
    {
      question_id: "q2", question_text: "When should you use indicators?",
      question_image_url: null, category_name: "Traffic Rules", display_order: 2,
      options: [
        { option_id: "o3", option_text: "Before turning" },
        { option_id: "o4", option_text: "Never" },
      ],
    },
  ],
};

export const attemptResult = {
  attempt_id: "a9", test_id: "t1", test_title: "Traffic Signs & Rules Practice",
  learner_id: "l1", started_at: "2026-12-19T10:00:00Z",
  submitted_at: "2026-12-19T10:05:00Z", time_taken_seconds: 300,
  total_questions: 2, correct_answers: 1, incorrect_answers: 0,
  unanswered_questions: 1, score_percentage: 50, passing_percentage: 60,
  result_status: "failed", attempt_status: "submitted",
  category_performance: [
    { category_name: "Traffic Signs", total: 1, correct: 1 },
    { category_name: "Traffic Rules", total: 1, correct: 0 },
  ],
  review: [
    {
      question_id: "q1", question_text: "What does a red traffic light mean?",
      category_name: "Traffic Signs", selected_option_id: "o1",
      correct_option_id: "o1", is_correct: true,
      explanation: "Red means stop before the stop line.",
      options: [
        { option_id: "o1", option_text: "Stop" },
        { option_id: "o2", option_text: "Go faster" },
      ],
    },
    {
      question_id: "q2", question_text: "When should you use indicators?",
      category_name: "Traffic Rules", selected_option_id: null,
      correct_option_id: "o3", is_correct: false,
      explanation: "Signal before turning or changing lanes.",
      options: [
        { option_id: "o3", option_text: "Before turning" },
        { option_id: "o4", option_text: "Never" },
      ],
    },
  ],
};

export const guardianRequest = {
  id: "ga1", learner_id: "l1", guardian_user_id: "u-guardian",
  relationship: "Mother", access_status: "pending",
  approved_at: null, revoked_at: null, created_at: "2026-12-18T10:00:00Z",
  learner_name: "Anjali Menon", learner_code: "LRN-0001",
  guardian_name: "Priya Menon", guardian_email: "priya@example.com",
};

export const guardianLink = {
  learner_id: "l1", learner_code: "LRN-0001", full_name: "Anjali Menon",
  relationship: "Mother", approved_at: "2026-12-18T11:00:00Z",
};
