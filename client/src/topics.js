import { Award, BookOpen, CalendarHeart, ChartNoAxesColumn, Megaphone, MessageCircleQuestion, Presentation, Volleyball } from 'lucide-react';

// The kinds of news. The ones with a `page` come from school work and link to it.
export const TOPICS = {
  notice: { label: 'Notice', Icon: Megaphone },
  event: { label: 'Event', Icon: CalendarHeart },
  sports: { label: 'Sports', Icon: Volleyball },
  achievement: { label: 'Achievement', Icon: Award },
  homework: { label: 'New homework', Icon: BookOpen, page: '/homework' },
  quiz: { label: 'New quiz', Icon: MessageCircleQuestion, page: '/quizzes' },
  lesson: { label: 'New lesson', Icon: Presentation, page: '/lessons' },
  marks: { label: 'New marks', Icon: ChartNoAxesColumn, page: '/marks' },
};
