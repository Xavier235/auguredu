// Curated fallback dataset for /courses — common NUC course codes/outlines.
// Titles/descriptions are original summaries. "notesUrl" points only to
// public open courseware (OpenStax / MIT OCW / Saylor / Wikibooks) so every
// link is free, legal and attributable. Live web results are added server-side.
export type CourseSourceEntry = {
  code: string;
  title: string;
  department: string;
  level: number;
  semester: 1 | 2;
  summary: string;
  notesUrl: string;
  source: string;
};

const OPENSTAX = "https://openstax.org";
const MIT = "https://ocw.mit.edu";
const SAYLOR = "https://learn.saylor.org";
const WIKI = "https://en.wikiversity.org/wiki";

export const COURSE_SOURCE: CourseSourceEntry[] = [
  { code: "CSC 101", title: "Introduction to Computer Science", department: "Computer Science", level: 100, semester: 1, summary: "Computing fundamentals: hardware, software, problem solving and intro to programming.", notesUrl: `${OPENSTAX}/details/books/introduction-computing`, source: "OpenStax" },
  { code: "CSC 102", title: "Introduction to Programming", department: "Computer Science", level: 100, semester: 2, summary: "Variables, loops, functions, arrays and debugging with Python-style pseudocode.", notesUrl: `${OPENSTAX}/details/books/python-programming`, source: "OpenStax" },
  { code: "CSC 103", title: "Computer Fundamentals", department: "Computer Science", level: 100, semester: 1, summary: "Number systems, logic gates, computer organisation.", notesUrl: `${WIKI}/Computer_Fundamentals`, source: "Wikiversity" },
  { code: "CSC 201", title: "Data Structures", department: "Computer Science", level: 200, semester: 1, summary: "Arrays, linked lists, stacks, queues, trees, graphs and Big-O analysis.", notesUrl: `${MIT}/courses/6-006-introduction-to-algorithms-spring-2020/`, source: "MIT OCW" },
  { code: "CSC 202", title: "Database Management", department: "Computer Science", level: 200, semester: 2, summary: "ER modelling, relational algebra, SQL and normalisation.", notesUrl: `${OPENSTAX}/books/relational-databases`, source: "OpenStax" },
  { code: "CSC 301", title: "Operating Systems", department: "Computer Science", level: 300, semester: 1, summary: "Processes, scheduling, memory management and file systems.", notesUrl: `${MIT}/courses/6-828-operating-system-engineering-fall-2012/`, source: "MIT OCW" },
  { code: "CSC 302", title: "Computer Networks", department: "Computer Science", level: 300, semester: 2, summary: "OSI/TCP-IP models, routing, DNS and network security basics.", notesUrl: `${MIT}/courses/6-829-computer-networks-fall-2011/`, source: "MIT OCW" },
  { code: "CSC 401", title: "Artificial Intelligence", department: "Computer Science", level: 400, semester: 1, summary: "Search, machine learning intro, expert systems and neural nets.", notesUrl: `${OPENSTAX}/books/introduction-ai`, source: "OpenStax" },
  { code: "CSC 402", title: "Software Engineering", department: "Computer Science", level: 400, semester: 2, summary: "SDLC, requirements, design patterns, testing and project management.", notesUrl: `${OPENSTAX}/details/books/software-engineering`, source: "OpenStax" },
  { code: "MTH 101", title: "Elementary Mathematics", department: "Mathematics", level: 100, semester: 1, summary: "Sets, binary operations, functions and introductory algebra.", notesUrl: `${OPENSTAX}/details/books/elementary-algebra`, source: "OpenStax" },
  { code: "MTH 102", title: "Calculus I", department: "Mathematics", level: 100, semester: 2, summary: "Limits, differentiation and applications of derivatives.", notesUrl: `${OPENSTAX}/details/books/calculus-volume-1`, source: "OpenStax" },
  { code: "MTH 201", title: "Linear Algebra", department: "Mathematics", level: 200, semester: 1, summary: "Matrices, determinants, vector spaces and eigenvalues.", notesUrl: `${OPENSTAX}/details/books/linear-algebra`, source: "OpenStax" },
  { code: "MTH 202", title: "Calculus II", department: "Mathematics", level: 200, semester: 2, summary: "Integration techniques, sequences, series and partial derivatives.", notesUrl: `${OPENSTAX}/details/books/calculus-volume-2`, source: "OpenStax" },
  { code: "MTH 301", title: "Real Analysis", department: "Mathematics", level: 300, semester: 1, summary: "Sequences, continuity, Riemann integration and power series.", notesUrl: `${MIT}/courses/18-100b-real-analysis-fall-2003/`, source: "MIT OCW" },
  { code: "MTH 302", title: "Numerical Analysis", department: "Mathematics", level: 300, semester: 2, summary: "Interpolation, numerical integration and iterative methods.", notesUrl: `${WIKI}/Numerical_Methods`, source: "Wikiversity" },
  { code: "PHY 101", title: "General Physics I", department: "Physics", level: 100, semester: 1, summary: "Mechanics: motion, forces, energy and momentum.", notesUrl: `${OPENSTAX}/details/books/university-physics-volume-1`, source: "OpenStax" },
  { code: "PHY 102", title: "General Physics II", department: "Physics", level: 100, semester: 2, summary: "Waves, electricity, magnetism and optics.", notesUrl: `${OPENSTAX}/details/books/university-physics-volume-2`, source: "OpenStax" },
  { code: "PHY 201", title: "Mathematical Methods", department: "Physics", level: 200, semester: 1, summary: "Vector calculus, Fourier series and PDE basics.", notesUrl: `${MIT}/courses/18-06-differential-equations-spring-2010/`, source: "MIT OCW" },
  { code: "BIO 101", title: "General Biology", department: "Biological Sciences", level: 100, semester: 1, summary: "Cell structure, genetics, evolution and ecology basics.", notesUrl: `${OPENSTAX}/details/books/biology-2e`, source: "OpenStax" },
  { code: "BIO 102", title: "Cell Biology", department: "Biological Sciences", level: 100, semester: 2, summary: "Cell organelles, transport, division and signalling.", notesUrl: `${OPENSTAX}/details/books/biology-2e`, source: "OpenStax" },
  { code: "BIO 301", title: "Microbiology", department: "Biological Sciences", level: 300, semester: 1, summary: "Bacteria, viruses, culture techniques and medical microbiology.", notesUrl: `${OPENSTAX}/details/books/microbiology`, source: "OpenStax" },
  { code: "CHM 101", title: "General Chemistry", department: "Chemistry", level: 100, semester: 1, summary: "Atomic structure, bonding, stoichiometry and periodicity.", notesUrl: `${OPENSTAX}/details/books/chemistry-2e`, source: "OpenStax" },
  { code: "CHM 201", title: "Organic Chemistry I", department: "Chemistry", level: 200, semester: 1, summary: "Hydrocarbons, functional groups and reaction mechanisms.", notesUrl: `${MIT}/courses/5-12-organic-chemistry-i-spring-2005/`, source: "MIT OCW" },
  { code: "ENG 101", title: "Use of English", department: "English", level: 100, semester: 1, summary: "Grammar, comprehension, essay writing and oral form.", notesUrl: `${SAYLOR}/course/english-composition`, source: "Saylor Academy" },
  { code: "ENG 102", title: "Communication Skills", department: "English", level: 100, semester: 2, summary: "Report writing, presentations and professional communication.", notesUrl: `${SAYLOR}/course/professional-communication`, source: "Saylor Academy" },
  { code: "GST 101", title: "Introduction to Entrepreneurship", department: "General Studies", level: 100, semester: 1, summary: "Business ideas, feasibility, funding and registration in Nigeria.", notesUrl: `${WIKI}/Entrepreneurship`, source: "Wikiversity" },
  { code: "GST 102", title: "Citizenship Education", department: "General Studies", level: 100, semester: 2, summary: "Nigerian constitution, rights, duties and national symbols.", notesUrl: `${WIKI}/Nigeria`, source: "Wikiversity" },
  { code: "ELE 101", title: "Electrical Engineering Basics", department: "Electrical Engineering", level: 100, semester: 1, summary: "Circuits, Ohm's law, KVL/KCL and transient basics.", notesUrl: `${OPENSTAX}/details/books/electrical-engineering`, source: "OpenStax" },
  { code: "CPE 101", title: "Introduction to Civil Engineering", department: "Civil Engineering", level: 100, semester: 1, summary: "Structures, surveying, materials and site practice.", notesUrl: `${WIKI}/Civil_Engineering`, source: "Wikiversity" },
  { code: "STA 101", title: "Introductory Statistics", department: "Statistics", level: 100, semester: 1, summary: "Data handling, probability, distributions and inference.", notesUrl: `${OPENSTAX}/details/books/introductory-statistics-2e`, source: "OpenStax" },
  { code: "ACC 101", title: "Principles of Accounting", department: "Accounting", level: 100, semester: 1, summary: "Double entry, ledgers, trial balance and financial statements.", notesUrl: `${OPENSTAX}/details/books/principles-financial-accounting`, source: "OpenStax" },
  { code: "ECO 101", title: "Principles of Economics", department: "Economics", level: 100, semester: 1, summary: "Demand, supply, market structure and national income.", notesUrl: `${OPENSTAX}/details/books/principles-economics-3e`, source: "OpenStax" },
  { code: "LAW 101", title: "Introduction to Law", department: "Law", level: 100, semester: 1, summary: "Legal systems, sources of law and Nigerian courts.", notesUrl: `${WIKI}/Nigerian_law`, source: "Wikiversity" },
  { code: "MED 101", title: "Human Anatomy I", department: "Medicine", level: 100, semester: 1, summary: "Skeletal, muscular and nervous systems with clinical links.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "NUR 101", title: "Foundations of Nursing", department: "Nursing", level: 100, semester: 1, summary: "Nursing process, ethics, infection control and patient care.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 403", title: "Cardiopulmonary Physiotherapy", department: "Physiotherapy", level: 400, semester: 1, summary: "Cardiac and pulmonary rehab: assessment, exercise prescription, airway clearance and monitoring.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 404", title: "Oncology Physiotherapy", department: "Physiotherapy", level: 400, semester: 1, summary: "Exercise and rehab during cancer care: fatigue, mobility, post-surgical recovery and safe loading.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 405", title: "Women's Health Physiotherapy", department: "Physiotherapy", level: 400, semester: 2, summary: "Pelvic floor, antenatal and postnatal physiotherapy, menopause exercise and women's health screening.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 406", title: "Paediatric Physiotherapy II", department: "Physiotherapy", level: 400, semester: 1, summary: "Child development, cerebral palsy, musculoskeletal and respiratory conditions in children, family-centred care.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 407", title: "Neurological Physiotherapy II", department: "Physiotherapy", level: 400, semester: 2, summary: "Stroke, spinal cord injury, Parkinson's and multiple sclerosis: neuroplasticity-based rehab and gait retraining.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 408", title: "Orthopaedic Physiotherapy", department: "Physiotherapy", level: 400, semester: 1, summary: "Joint injuries, fractures, post-operative orthopaedic rehab, splinting and return-to-sport criteria.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "PHT 409", title: "Geriatric Physiotherapy", department: "Physiotherapy", level: 400, semester: 2, summary: "Ageing, falls prevention, frailty, balance and exercise for older adults.", notesUrl: `${OPENSTAX}/details/books/anatomy-and-physiology-2e`, source: "OpenStax" },
  { code: "EDU 101", title: "Introduction to Education", department: "Education", level: 100, semester: 1, summary: "Philosophy, aims and organisation of education in Nigeria.", notesUrl: `${WIKI}/Education_in_Nigeria`, source: "Wikiversity" },
];

export const COURSE_DEPARTMENTS = [...new Set(COURSE_SOURCE.map(c => c.department))].sort();
export const COURSE_LEVELS = [100, 200, 300, 400];
