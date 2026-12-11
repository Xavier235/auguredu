// Textbook Course Access (mentor model) — original teaching content, never
// copied textbook text. Each course teaches the way he described: a primer
// that explains from zero, then short quizzes that find knowledge gaps and
// re-quiz exactly those gaps until none remain.

export type CoursePrimer = { heading: string; body: string };
export type CourseQuestion = { q: string; options: string[]; answer: number; topic: string };
export type CoursePassCourse = {
  id: string;
  code: string;
  title: string;
  dept: string;
  level: number;
  blurb: string;
  /** Typical textbook cost (mentor example: a ₦20,000 chemistry book). */
  bookPriceNaira: number;
  /** Monthly access price in note points (1 point = ₦1). */
  monthPoints: number;
  primer: CoursePrimer[];
  quiz: CourseQuestion[];
};

export const COURSE_PASS_COURSES: CoursePassCourse[] = [
  {
    id: "chm-101",
    code: "CHM 101",
    title: "Introduction to Chemistry",
    dept: "Science",
    level: 100,
    blurb: "Atoms, bonds, acids and the mole — the foundation every science course builds on.",
    bookPriceNaira: 20000,
    monthPoints: 2000,
    primer: [
      { heading: "Atoms are the building blocks", body: "Every substance is made of atoms. An atom has a tiny, dense nucleus (protons and neutrons) and electrons moving around it. The proton count decides which element it is — count the protons and you know the element." },
      { heading: "The mole counts atoms in bulk", body: "One mole is 6.02 × 10²³ particles — a chemist's way of counting atoms in grams. If you can convert grams to moles, most reaction calculations become simple ratios." },
      { heading: "Acids, bases and pH", body: "Acids donate H⁺, bases accept it. The pH scale measures how acidic a solution is: below 7 is acidic, above 7 is basic, 7 is neutral. Each step changes the acidity ten times over." },
    ],
    quiz: [
      { q: "What decides which element an atom is?", options: ["Its electron count", "Its proton count", "Its neutron count", "Its total mass"], answer: 1, topic: "Atoms" },
      { q: "One mole of any substance contains how many particles (approximately)?", options: ["6.02 × 10²¹", "6.02 × 10²³", "3.01 × 10²³", "6.02 × 10²⁰"], answer: 1, topic: "The mole" },
      { q: "A solution with pH 2 is:", options: ["Strongly acidic", "Strongly basic", "Neutral", "Slightly acidic"], answer: 0, topic: "Acids and pH" },
      { q: "Each step down the pH scale means the solution is:", options: ["Twice as acidic", "Ten times as acidic", "Half as acidic", "Equally acidic"], answer: 1, topic: "Acids and pH" },
      { q: "A base is a substance that:", options: ["Donates H⁺", "Donates electrons only", "Accepts H⁺", "Releases neutrons"], answer: 2, topic: "Acids and pH" },
      { q: "The nucleus of an atom contains:", options: ["Only electrons", "Only neutrons", "Protons and electrons", "Protons and neutrons"], answer: 3, topic: "Atoms" },
    ],
  },
  {
    id: "eet-201",
    code: "EET 201",
    title: "Electrical Technology — Theory",
    dept: "Engineering",
    level: 200,
    blurb: "Circuits, current, voltage and safety regulations — the theory behind last year's practical work.",
    bookPriceNaira: 18000,
    monthPoints: 2000,
    primer: [
      { heading: "Current, voltage and resistance", body: "Current (amps) is the flow of charge. Voltage (volts) is the push behind it. Resistance (ohms) opposes the flow. Together they follow Ohm's law: V = I × R." },
      { heading: "Series and parallel circuits", body: "In series, components share the same current and voltages add up. In parallel, they share the same voltage and currents add up. Knowing which layout a circuit uses tells you how to calculate." },
      { heading: "Safety regulations matter", body: "Electrical theory is also about rules that keep people alive: correct earthing, overcurrent protection (fuses and breakers), and cable sizing. Regulations exist because theory has consequences." },
    ],
    quiz: [
      { q: "Ohm's law states that:", options: ["V = I / R", "V = I × R", "V = R / I", "I = V × R"], answer: 1, topic: "Ohm's law" },
      { q: "In a series circuit, the current through every component is:", options: ["The same", "Split equally", "Zero", "Doubled"], answer: 0, topic: "Series circuits" },
      { q: "In a parallel circuit, the voltage across every component is:", options: ["Split equally", "Doubled", "The same", "Zero"], answer: 2, topic: "Parallel circuits" },
      { q: "The unit of electrical resistance is the:", options: ["Ampere", "Volt", "Ohm", "Watt"], answer: 2, topic: "Ohm's law" },
      { q: "A fuse protects a circuit by:", options: ["Storing charge", "Breaking the circuit on overcurrent", "Increasing voltage", "Cooling wires"], answer: 1, topic: "Safety" },
      { q: "Earthing (grounding) works by:", options: ["Adding resistance", "Giving fault current a safe path to ground", "Increasing current", "Storing energy"], answer: 1, topic: "Safety" },
    ],
  },
  {
    id: "csc-101",
    code: "CSC 101",
    title: "Introduction to Computer Science",
    dept: "Computer Science",
    level: 100,
    blurb: "How computers think: binary, algorithms, and writing your first working programs.",
    bookPriceNaira: 15000,
    monthPoints: 1500,
    primer: [
      { heading: "Computers speak binary", body: "Everything a computer stores — numbers, text, images — becomes 1s and 0s. One binary digit is called a bit; eight bits make a byte. Once you can convert between binary and decimal, hardware stops being magic." },
      { heading: "Algorithms are recipes", body: "An algorithm is a step-by-step recipe that always finishes and gives the right answer. Programs are just algorithms written in a language the machine can run. Sorting, searching, and calculating are all algorithms." },
      { heading: "Variables hold values", body: "A variable is a named box that holds a value your program can read and change. Every program you write is mostly boxes, decisions (if), and repetition (loops)." },
    ],
    quiz: [
      { q: "One byte is equal to:", options: ["2 bits", "4 bits", "8 bits", "16 bits"], answer: 2, topic: "Binary" },
      { q: "The decimal number 5 in binary is:", options: ["101", "110", "100", "111"], answer: 0, topic: "Binary" },
      { q: "An algorithm must:", options: ["Be written in Python", "Always finish and give a correct result", "Be long", "Use loops"], answer: 1, topic: "Algorithms" },
      { q: "A variable in a program is:", options: ["A type of computer", "A named box holding a value", "A storage device", "A command"], answer: 1, topic: "Variables" },
      { q: "Binary uses which two digits?", options: ["0 and 1", "1 and 2", "0 and 9", "1 and 10"], answer: 0, topic: "Binary" },
      { q: "A loop in a program is used to:", options: ["Store files", "Repeat steps", "Connect to the internet", "Delete data"], answer: 1, topic: "Variables" },
    ],
  },
];
