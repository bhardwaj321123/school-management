// Builds the demo timetable: 6 days of 7 periods for every section, without clashes.
//
// Sections are grouped in blocks of at most 4 that share the same 7 subject teachers.
// Each day has 6 of the 7 subjects (2 of them practicals) and 1 activity. Every section in a block
// has the same day, but starts one period later than the section before it, like people in a round
// song. So a teacher is never needed in two rooms at once, and never teaches more than 4 periods a day.
const DAYS = [1, 2, 3, 4, 5, 6];
const PERIODS = 7;

// block: { activities: [...], sections: [{ id, teachers: [{ id, subject }, ... 7 of them] }, ...] }
export function makeTimetable(block) {
  const lessons = [];
  for (const day of DAYS) {
    const today = [];
    block.sections.forEach((section, row) => {
      const subjects = section.teachers.filter((_, index) => index !== day - 1); // one subject rests each day
      subjects.forEach((teacher, index) => {
        const kind = index % 3 === day % 3 ? 'practical' : 'lecture'; // 2 of the 6
        today.push({ classId: section.id, day, period: periodFor(index, row, day), kind, subject: teacher.subject, teacherId: teacher.id });
      });
    });

    // Each activity goes to a teacher of the block who is free then and has no other activity that day.
    const everyone = [...new Set(block.sections.flatMap((section) => section.teachers.map((teacher) => teacher.id)))];
    const alreadyLeading = new Set();
    block.sections.forEach((section, row) => {
      const period = periodFor(6, row, day);
      const isFree = (id) => !alreadyLeading.has(id) && !today.some((lesson) => lesson.teacherId === id && lesson.period === period);
      const lessonsOf = (id) => today.filter((lesson) => lesson.teacherId === id).length;
      const [teacherId] = everyone.filter(isFree).sort((a, b) => lessonsOf(a) - lessonsOf(b));
      alreadyLeading.add(teacherId);
      const subject = block.activities[(day + row) % block.activities.length];
      today.push({ classId: section.id, day, period, kind: 'activity', subject, teacherId });
    });
    lessons.push(...today);
  }
  return lessons;
}

const periodFor = (index, row, day) => ((index + row + day) % PERIODS) + 1;
