// The two demo schools. They show that the same app looks different and holds different people for each school.
export const DEMO_SCHOOLS = {
  school1: {
    school: {
      name: 'School 1',
      tagline: 'Learn something new every day',
      about: 'School 1 is a full-day school from Nursery to Class 12. Mornings are for lessons and practicals. There is time for lunch, a nap and play, and the day ends with clubs.\n\nThis is sample text. The school admin can change it, together with the name, logo, photo and colours.',
      main_color: '#8c2531', accent_color: '#a9d6f2', style: 'classic', building: 'redbrick',
    },
    randomStart: 2026,
    people: {
      admin: 'Meera Nair', principal: 'Vasant Kamath', maths: 'Rahul Verma', english: 'Sunita Rao', parent: 'Neha Mehta',
      class9A: ['Kabir Mehta', 'Ananya Iyer', 'Rohan Das', 'Zoya Khan', 'Dev Patel'],
      class9B: ['Isha Mehta', 'Arjun Singh', 'Bhavna Shah', 'Chirag Dutta', 'Esha Ghosh'],
    },
  },
  school2: {
    school: {
      name: 'School 2',
      tagline: 'Play hard, think big, be kind',
      about: 'School 2 is a full-day school from Nursery to Class 12, with sports, drama and music every week.\n\nThis is sample text. The school admin can change it, together with the name, logo, photo and colours.',
      main_color: '#0c3470', accent_color: '#ffb52e', style: 'modern', building: 'courtyard',
    },
    randomStart: 77,
    people: {
      admin: 'Farah Sheikh', principal: 'Joseph Mathew', maths: 'Nandini Pillai', english: 'Imran Qureshi', parent: 'Suresh Reddy',
      class9A: ['Diya Reddy', 'Aarav Joshi', 'Manan Kapoor', 'Riya Bose', 'Ishita Menon'],
      class9B: ['Vihaan Reddy', 'Tanvi Kulkarni', 'Nikhil Saxena', 'Pooja Nambiar', 'Armaan Gupta'],
    },
  },
};
