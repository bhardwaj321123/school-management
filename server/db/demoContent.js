// The words of the demo school. All names are made up.

export const FIRST_NAMES = [
  'Aditi', 'Akash', 'Alisha', 'Aman', 'Amrita', 'Anika', 'Ansh', 'Arnav', 'Asha', 'Ayaan', 'Bela', 'Charu', 'Daksh', 'Devika',
  'Dhruv', 'Ekta', 'Faiz', 'Fatima', 'Gaurav', 'Geeta', 'Hana', 'Hari', 'Inaya', 'Ishaan', 'Jasleen', 'Jatin', 'Kiran', 'Kunal',
  'Lavanya', 'Leela', 'Madhav', 'Mahi', 'Maria', 'Meher', 'Mohit', 'Myra', 'Naina', 'Naman', 'Navya', 'Nisha', 'Ojas', 'Parth',
  'Pihu', 'Pranav', 'Prisha', 'Raghav', 'Rehan', 'Rhea', 'Ritika', 'Rudra', 'Saanvi', 'Samar', 'Sara', 'Shaurya', 'Shreya',
  'Siddharth', 'Simran', 'Tara', 'Tejas', 'Uday', 'Uma', 'Vanya', 'Varun', 'Veer', 'Vidya', 'Yash', 'Yusuf', 'Zain', 'Zara',
];
export const LAST_NAMES = [
  'Agarwal', 'Ahmed', 'Bajaj', 'Banerjee', 'Bhat', 'Chauhan', 'DSouza', 'Dubey', 'Fernandes', 'Gill', 'Hegde', 'Jha', 'Khanna',
  'Krishnan', 'Kumar', 'Lal', 'Malhotra', 'Mishra', 'Naidu', 'Pandey', 'Rao', 'Rathore', 'Sen', 'Sethi', 'Sharma', 'Sinha',
  'Tiwari', 'Trivedi', 'Usmani', 'Varghese', 'Yadav',
];

const LITTLE_ACTIVITIES = ['Play time', 'Music and dance', 'Clay and craft', 'Yoga', 'Puppet drama', 'Running games'];
const ACTIVITIES = ['Sports', 'Drama', 'Gym', 'Music', 'Yoga', 'Dance', 'Art'];

// One level is a group of classes that learn the same subjects.
// A quiz question is [question, right answer, three wrong answers].
export const LEVELS = [
  {
    blocks: [['Nursery', 'LKG'], ['UKG']],
    subjects: ['English', 'Hindi', 'Numbers', 'Rhymes and stories', 'Our world', 'Drawing', 'Good habits'],
    activities: LITTLE_ACTIVITIES,
    exams: ['Skill check 1', 'Skill check 2'],
    homework: [
      ['Our world', 'My family tree', 'Stick or draw a picture of each person in your family. An adult can help with the names.'],
      ['Numbers', 'Count the spoons', 'Count the spoons in your kitchen and draw them. Upload a photo of the drawing.'],
      ['Drawing', 'Draw your favourite animal', 'Use at least three colours.'],
    ],
    quizzes: [
      ['Our world', 'Animals around us', [
        ['Which animal says "moo"?', 'Cow', 'Cat', 'Duck', 'Dog'],
        ['Which animal can fly?', 'Parrot', 'Goat', 'Fish', 'Horse'],
        ['Where does a fish live?', 'In water', 'In a nest', 'In a tree', 'In a kennel'],
      ]],
      ['Numbers', 'Counting to ten', [
        ['Which number comes after 4?', '5', '3', '7', '1'],
        ['How many legs does a dog have?', '4', '2', '6', '8'],
        ['Which is more?', '9', '2', '5', '3'],
      ]],
    ],
    lesson: ['Rhymes and stories', 'Rhymes to sing at home', 'Sing one rhyme together each evening.\nClap on every beat.'],
  },
  {
    blocks: [['1', '2'], ['3', '4'], ['5']],
    subjects: ['English', 'Hindi', 'Maths', 'Environmental studies', 'Computers', 'General knowledge', 'Art'],
    activities: ACTIVITIES,
    exams: ['Unit test 1', 'Half-yearly', 'Unit test 2'],
    homework: [
      ['Environmental studies', 'Plants near my home', 'Find three plants near your home. Write or draw what you see.'],
      ['Maths', 'Times tables practice', 'Write the tables of 3, 4 and 5. Upload a photo.'],
      ['English', 'A letter to a friend', 'Write five lines to a friend about your last holiday.'],
    ],
    quizzes: [
      ['General knowledge', 'India quiz', [
        ['What is the capital of India?', 'New Delhi', 'Mumbai', 'Kolkata', 'Chennai'],
        ['Which is the national animal of India?', 'Tiger', 'Lion', 'Elephant', 'Peacock'],
        ['How many colours does a rainbow have?', '7', '5', '6', '8'],
      ]],
      ['Maths', 'Quick sums', [
        ['What is 7 × 6?', '42', '36', '48', '13'],
        ['What is half of 50?', '25', '20', '30', '15'],
        ['How many minutes are in one hour?', '60', '30', '100', '24'],
      ]],
    ],
    lesson: ['Environmental studies', 'How plants grow', 'A plant needs water, air and sunlight.\nThe roots take in water. The leaves make food.'],
  },
  {
    blocks: [['6', '7'], ['8'], ['9', '10']],
    subjects: ['English', 'Hindi', 'Maths', 'Science', 'Social science', 'Computers', 'Sanskrit'],
    activities: ACTIVITIES,
    exams: ['Unit test 1', 'Unit test 2', 'Half-yearly', 'Unit test 3'],
    homework: [
      ['Science', 'Kitchen experiment', 'Mix baking soda and lemon juice. Write what you see and why it happens.'],
      ['Maths', 'Fractions worksheet', 'Solve questions 1 to 12 from chapter 5. Upload a photo or PDF.'],
      ['Social science', 'Map of rivers', 'Mark five rivers on an outline map of India.'],
    ],
    quizzes: [
      ['Science', 'Light and sound', [
        ['Which travels faster?', 'Light', 'Sound', 'Both are the same', 'Wind'],
        ['What does a prism do to white light?', 'Splits it into colours', 'Stops it', 'Makes it louder', 'Turns it black'],
        ['Sound cannot travel through what?', 'Empty space', 'Water', 'Steel', 'Air'],
      ]],
      ['Social science', 'Our Constitution', [
        ['When did the Constitution of India come into force?', '26 January 1950', '15 August 1947', '26 November 1949', '2 October 1950'],
        ['Who chaired the drafting committee?', 'B. R. Ambedkar', 'Sardar Patel', 'C. Rajagopalachari', 'Sarojini Naidu'],
        ['How old must a voter be in India?', '18', '16', '21', '25'],
      ]],
    ],
    lesson: ['Science', 'Light: the main ideas', 'Light travels in straight lines.\nIt bends when it goes from air into water. This is called refraction.'],
  },
  {
    // In Class 11 and 12, section A is the science stream and section B is the commerce stream.
    blocks: [['11', '12']],
    section: 'A',
    stream: 'Science',
    subjects: ['Physics', 'Chemistry', 'Biology', 'Maths', 'English', 'Computer science', 'Physical education'],
    activities: ACTIVITIES,
    exams: ['Unit test 1', 'Half-yearly', 'Unit test 2'],
    homework: [
      ['Physics', 'Projectile motion problems', 'Solve the five problems at the end of the chapter. Show each step.'],
      ['Chemistry', 'Periodic trends', 'Explain how atomic size changes along a period and down a group.'],
      ['Computer science', 'Python: count the vowels', 'Write a function that counts the vowels in a text.'],
    ],
    quizzes: [
      ['Physics', 'Units and vectors', [
        ['Which of these is a vector?', 'Velocity', 'Speed', 'Mass', 'Time'],
        ['What is the SI unit of force?', 'newton', 'joule', 'watt', 'pascal'],
        ['What does the slope of a velocity-time graph give?', 'Acceleration', 'Distance', 'Force', 'Speed'],
      ]],
      ['Chemistry', 'Atoms and bonds', [
        ['How many protons does carbon have?', '6', '12', '8', '4'],
        ['Which bond shares electrons?', 'Covalent', 'Ionic', 'Metallic', 'Hydrogen'],
        ['What is the pH of pure water at 25 °C?', '7', '0', '14', '5'],
      ]],
    ],
    lesson: ['Physics', 'Equations of motion', 'v = u + at\ns = ut + ½at²\nv² = u² + 2as\nThey work only when the acceleration is constant.'],
  },
  {
    blocks: [['11', '12']],
    section: 'B',
    stream: 'Commerce',
    subjects: ['Accountancy', 'Business studies', 'Economics', 'Maths', 'English', 'Informatics practices', 'Physical education'],
    activities: ACTIVITIES,
    exams: ['Unit test 1', 'Half-yearly', 'Unit test 2'],
    homework: [
      ['Accountancy', 'Journal entries', 'Record the ten transactions on page 42 in the journal.'],
      ['Economics', 'Demand in your street', 'Ask one shopkeeper how sales change when a price changes. Write half a page.'],
      ['Business studies', 'A plan for a tea stall', 'List the costs, the price of a cup and the profit for one day.'],
    ],
    quizzes: [
      ['Accountancy', 'The basics of accounts', [
        ['Assets equal liabilities plus what?', 'Capital', 'Sales', 'Expenses', 'Cash'],
        ['Which of these is an asset?', 'Machinery', 'Loan from a bank', 'Creditors', 'Rent owed'],
        ['Where is a transaction recorded first?', 'Journal', 'Ledger', 'Trial balance', 'Balance sheet'],
      ]],
      ['Economics', 'Demand and supply', [
        ['When the price rises, demand usually does what?', 'Falls', 'Rises', 'Stays the same', 'Disappears'],
        ['Tea and coffee are what kind of goods?', 'Substitutes', 'Complements', 'Free goods', 'Public goods'],
        ['Which bank is the central bank of India?', 'RBI', 'SBI', 'HDFC', 'NABARD'],
      ]],
    ],
    lesson: ['Economics', 'The law of demand', 'When the price of a good rises, people buy less of it, if nothing else changes.'],
  },
];

// [name, weekday, place, coach, seats, youngest grade_order, oldest grade_order]
export const CLUBS = [
  ['Gym', 1, 'Fitness hall', 'Coach Balbir Sandhu', 40, 8, 14],
  ['Story and puppet theatre', 1, 'Library', 'Coach Lata Kini', 50, 0, 5],
  ['Drama', 1, 'Main stage', 'Coach Ruksana Mirza', 45, 6, 14],
  ['Football', 2, 'Big field', 'Coach Peter Lobo', 70, 5, 14],
  ['Dance', 2, 'Dance room', 'Coach Shobha Nayak', 90, 0, 14],
  ['Cricket', 3, 'Big field', 'Coach Irfan Shaikh', 70, 5, 14],
  ['Music and choir', 3, 'Music room', 'Coach Thomas Kurian', 90, 0, 14],
  ['Yoga', 4, 'Garden', 'Coach Sudha Bhave', 100, 0, 14],
  ['Robotics', 4, 'Computer lab', 'Coach Nitin Oak', 45, 7, 14],
  ['Badminton', 5, 'Indoor court', 'Coach Pema Lepcha', 30, 6, 14],
  ['Art and craft', 5, 'Art room', 'Coach Farida Contractor', 80, 0, 14],
  ['Chess', 5, 'Library', 'Coach Ramesh Iyengar', 60, 3, 14],
];

export const FILMS = [
  ['The Robot Who Learned Cricket', 'A village team gets an unusual twelfth player.'],
  ['Journey to the Coral City', 'An animated trip to the bottom of the sea.'],
  ['The Last Bus to Shimla', 'Five friends, one snowstorm and a very old bus.'],
  ['Letters from the Moon', 'A girl writes to an astronaut, and the astronaut writes back.'],
];

// [topic, title, text, hours ago]. The writer is the principal.
export const SCHOOL_NEWS = [
  ['event', 'Annual Day is on the way', 'Every class performs this year. Practice is in the activity period, and costumes are due two weeks before the show. Families are welcome from 5 pm.', 5],
  ['sports', 'Under-14 football team reaches the final', 'Our team won 3-1 on Saturday. The final is next weekend on the big field. Come and cheer!', 27],
  ['notice', 'Winter uniform from Monday', 'Please send a navy sweater with your child. Name labels help us to return lost ones.', 50],
  ['achievement', 'Three students win the city science fair', 'Their model turns kitchen waste into cooking gas. It is on show in the science lab all week.', 74],
  ['notice', 'Parent and teacher meeting', 'Meetings are on the second Saturday from 9 am to 12 noon. You can also write to any teacher in Messages.', 98],
  ['event', 'Book week in the library', 'Bring one book you have finished and take another one home.', 146],
  ['sports', 'Sports day results', 'Blue house wins by 12 points. Photos are on the board near the main stage.', 170],
];

export const TEACHER_COMMENTS = [
  'Explains slowly and checks that everyone follows.', 'Good lessons. More practice sheets would help.', 'The class is sometimes too fast.',
  'Always ready to answer questions.', null, null, null,
];
export const PARENT_COMMENTS = [
  'Replies quickly to messages.', 'My child talks about these lessons at dinner.', 'Please share homework earlier in the week.', null, null, null, null,
];
export const ABOUT_ME = [
  'I like cricket and dal chawal.', 'Football, comics and my dog Bruno.', 'I want to be a pilot.', 'I collect old coins.', 'I love to paint.',
  'Reading is my favourite thing.', 'I play the tabla.', null, null,
];
