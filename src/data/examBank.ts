// Guest-friendly offline quiz bank for /quiz (no sign-in, no server needed)
// Original questions modelled on JAMB/WAEC/NECO patterns. Not copied past papers.

export type GuestQuestion = {
  q: string;
  options: string[];
  answer: number;
  explanation: string;
  topic: string;
  difficulty: 'easy' | 'standard' | 'hard';
};

export type GuestSet = {
  id: string;
  subject: string;
  board: 'jamb' | 'waec' | 'neco';
  description: string;
  questions: GuestQuestion[];
};

export const QUIZ_SETS: GuestSet[] = [
  {
    id: 'english-guest',
    subject: 'Use of English',
    board: 'jamb',
    description: 'Synonyms, antonyms, concord, idioms & prepositions — core JAMB English',
    questions: [
      { q: 'Choose the option nearest in meaning to the underlined word: The principal gave a BRIEF summary of the meeting.', options: ['Short','Lengthy','Boring','Secret'], answer: 0, explanation: "'Brief' means short in duration or length.", topic: 'Synonyms', difficulty: 'easy' },
      { q: 'Choose the option opposite in meaning to: She is very DILIGENT in her studies.', options: ['Hardworking','Careless','Smart','Serious'], answer: 1, explanation: "'Diligent' means careful and hardworking; opposite is careless.", topic: 'Antonyms', difficulty: 'easy' },
      { q: 'Neither the students nor the teacher ___ in class yesterday.', options: ['was','were','is','are'], answer: 0, explanation: 'With neither...nor, the verb agrees with the nearer subject. Nearer is "the teacher" (singular), so "was".', topic: 'Concord', difficulty: 'standard' },
      { q: 'Choose the correct preposition: The committee is in charge ___ the library.', options: ['for','of','with','by'], answer: 1, explanation: "'In charge of' is the correct collocation.", topic: 'Prepositions', difficulty: 'easy' },
      { q: 'Select the best meaning of the idiom: To hit the books means:', options: ['To beat a book','To study hard','To tear pages','To buy books'], answer: 1, explanation: "'Hit the books' means to start studying seriously.", topic: 'Idioms', difficulty: 'easy' },
      { q: 'The sentence: "He has lived here ___ 2020." Choose the correct clause.', options: ['for','since','from','during'], answer: 1, explanation: "'Since' is used with a point in time (2020).", topic: 'Prepositions', difficulty: 'standard' },
      { q: 'Obsolete means:', options: ['Very old and no longer used','Very new','Expensive','Hidden'], answer: 0, explanation: "'Obsolete' means no longer in use.", topic: 'Synonyms', difficulty: 'standard' },
      { q: 'If I ___ the answer, I would have told you.', options: ['knew','had known','know','knows'], answer: 1, explanation: 'Second conditional with perfect aspect: "had known".', topic: 'Concord', difficulty: 'hard' },
      { q: 'Choose the correct English: The police ___ arrested the suspect.', options: ['has','have','is','was'], answer: 1, explanation: "'Police' is plural, so have.", topic: 'Concord', difficulty: 'standard' },
      { q: 'A blessing in disguise refers to:', options: ['A gift wrapped','A misfortune that turns out good','A hidden curse','A prayer'], answer: 1, explanation: 'A misfortune that later proves beneficial.', topic: 'Idioms', difficulty: 'easy' },
    ],
  },
  {
    id: 'math-guest',
    subject: 'Mathematics',
    board: 'jamb',
    description: 'Algebra, geometry, calculus basics & trigonometry',
    questions: [
      { q: 'Simplify: 2x + 3x - 5 = 15. What is x?', options: ['2','4','5','10'], answer: 1, explanation: '5x = 20 => x = 4.', topic: 'Algebra', difficulty: 'easy' },
      { q: 'What is the derivative of x^3?', options: ['x^2','3x^2','3x','x^4/4'], answer: 1, explanation: 'd/dx x^3 = 3x^2.', topic: 'Calculus', difficulty: 'standard' },
      { q: 'In a right triangle, sin(30°) = ?', options: ['1/2','√3/2','1','0'], answer: 0, explanation: 'sin 30° = 0.5.', topic: 'Trigonometry', difficulty: 'easy' },
      { q: 'The area of a circle radius 7 cm (use π=22/7) is:', options: ['154 cm²','44 cm²','22 cm²','308 cm²'], answer: 0, explanation: 'πr² = (22/7)*49 = 154 cm².', topic: 'Geometry', difficulty: 'easy' },
      { q: 'Solve: x² - 5x + 6 = 0. Solutions are:', options: ['2 and 3','-2 and -3','1 and 6','-1 and -6'], answer: 0, explanation: '(x-2)(x-3)=0 => 2,3.', topic: 'Algebra', difficulty: 'standard' },
      { q: 'What is log10(1000)?', options: ['3','10','100','2'], answer: 0, explanation: '10³=1000 so log=3.', topic: 'Exponentials', difficulty: 'easy' },
      { q: 'The nth term of 2,5,8,11... is:', options: ['3n-1','3n+1','2n+3','n+1'], answer: 0, explanation: 'Difference 3, first 2 => 3n-1.', topic: 'Sequences', difficulty: 'standard' },
      { q: 'Integral of 2x dx is:', options: ['x² + C','2 + C','x + C','2x² + C'], answer: 0, explanation: '∫2x dx = x²+C.', topic: 'Calculus', difficulty: 'standard' },
      { q: 'Matrix [[2,1],[0,3]] determinant is:', options: ['6','5','1','0'], answer: 0, explanation: '2*3 - 1*0 = 6.', topic: 'Matrices', difficulty: 'hard' },
      { q: 'Probability of getting a head in 2 coin tosses both heads = ?', options: ['1/4','1/2','3/4','1'], answer: 0, explanation: 'HH is 1 of 4 outcomes.', topic: 'Probability', difficulty: 'easy' },
    ],
  },
  {
    id: 'physics-guest',
    subject: 'Physics',
    board: 'jamb',
    description: 'Mechanics, waves, electricity & thermodynamics essentials',
    questions: [
      { q: 'Newton\'s second law: F = ?', options: ['mv','ma','m/a','mv²'], answer: 1, explanation: 'Force = mass × acceleration.', topic: 'Mechanics', difficulty: 'easy' },
      { q: 'SI unit of force is:', options: ['Joule','Newton','Watt','Pascal'], answer: 1, explanation: 'Newton (N).', topic: 'Mechanics', difficulty: 'easy' },
      { q: 'Speed of light in vacuum ≈ ?', options: ['3×10⁸ m/s','3×10⁶ m/s','1.5×10⁸ m/s','9.8 m/s'], answer: 0, explanation: 'c ≈ 3.0×10⁸ m/s.', topic: 'Waves', difficulty: 'easy' },
      { q: 'Ohm\'s law: V = ?', options: ['I/R','IR','R/I','I²R'], answer: 1, explanation: 'Voltage = current × resistance.', topic: 'Electricity', difficulty: 'easy' },
      { q: 'Which is a vector quantity?', options: ['Speed','Distance','Velocity','Energy'], answer: 2, explanation: 'Velocity has magnitude + direction.', topic: 'Mechanics', difficulty: 'easy' },
      { q: 'Frequency unit is:', options: ['Metre','Hertz','Second','Ampere'], answer: 1, explanation: 'Hertz = cycles per second.', topic: 'Waves', difficulty: 'easy' },
      { q: 'Heat transfer by movement of particles in a medium is:', options: ['Conduction','Convection','Radiation','Evaporation'], answer: 1, explanation: 'Convection is bulk fluid movement.', topic: 'Thermodynamics', difficulty: 'standard' },
      { q: 'Power = Work / ?', options: ['Force','Time','Distance','Mass'], answer: 1, explanation: 'Power = Energy/time.', topic: 'Mechanics', difficulty: 'easy' },
      { q: 'Redshift in light indicates:', options: ['Source moving away','Source approaching','Brighter star','Hotter star'], answer: 0, explanation: 'Wavelength stretched as source recedes.', topic: 'Waves', difficulty: 'standard' },
      { q: 'Resistance parallel: 1/Rp = 1/R1 + 1/R2. For 6Ω and 3Ω, Rp = ?', options: ['2 Ω','4 Ω','9 Ω','1.5 Ω'], answer: 0, explanation: '1/Rp = 1/6 + 1/3 = 1/2, so Rp = 2 ohm.', topic: 'Electricity', difficulty: 'standard' },
    ],
  },
];

export const QUIZ_SUBJECTS = QUIZ_SETS.map(s => s.subject);
