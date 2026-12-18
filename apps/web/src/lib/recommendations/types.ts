export interface SimilarTestCard {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  examType: string | null;
  subject: string | null;
  difficulty: string;
  language: string;
  tags: string[];
  questionCount: number;
  durationMinutes: number;
  attemptCount: number;
  participantCount: number;
  ratingAverage: number | null;
  ratingCount: number;
  score: number;
  reasons: string[];
  aiGenerated: boolean;
}
