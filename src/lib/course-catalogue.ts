// Nigerian university course catalogue used by the CGPA forecaster.
// Codes and units are based on the common NUC BMAS / typical departmental
// course lists across UNILAG, LASU, OAU, UI, UNN, Covenant, Babcock, etc.
//
// To extend: add a department to DEPARTMENTS and append courses to COURSES
// with the matching `department`, `level` ("100" → "600") and `semester`.
//
// Coverage note (Dec 2026): every department has 100–400 level courses.
// Courses added to fill empty department/level cells are typical
// representative core courses, not a specific university's official list.
// Semester placement is typical placement for filtering, not
// university-official — always check your department's own outline.
//
// Alignment pass (19 Dec 2026): flagship NUC CCMAS 2023 courses missing
// from a department were added, and duplicate-topic slots were retitled
// to the official flagship topic, keeping house codes where topic and
// level already matched. See the provenance block above DEPT_COURSES.

export type AcademicLevel = "100" | "200" | "300" | "400" | "500" | "600";

export const LEVELS: AcademicLevel[] = ["100", "200", "300", "400", "500", "600"];

export type CatalogueCourse = {
  code: string;
  title: string;
  units: number;
  department: string; // matches Department.id
  level: AcademicLevel;
  semester: 1 | 2;
};

export type Department = {
  id: string;
  name: string;
  faculty: string;
};

export const DEPARTMENTS: Department[] = [
  { id: "csc", name: "Computer Science", faculty: "Science" },
  { id: "mth", name: "Mathematics", faculty: "Science" },
  { id: "phy", name: "Physics", faculty: "Science" },
  { id: "chm", name: "Chemistry", faculty: "Science" },
  { id: "bio", name: "Biology / Biological Sciences", faculty: "Science" },
  { id: "bch", name: "Biochemistry", faculty: "Science" },
  { id: "mcb", name: "Microbiology", faculty: "Science" },
  { id: "eee", name: "Electrical / Electronic Engineering", faculty: "Engineering" },
  { id: "mee", name: "Mechanical Engineering", faculty: "Engineering" },
  { id: "cve", name: "Civil Engineering", faculty: "Engineering" },
  { id: "che", name: "Chemical Engineering", faculty: "Engineering" },
  { id: "acc", name: "Accounting", faculty: "Management Sciences" },
  { id: "bus", name: "Business Administration", faculty: "Management Sciences" },
  { id: "eco", name: "Economics", faculty: "Social Sciences" },
  { id: "mac", name: "Mass Communication", faculty: "Social Sciences" },
  { id: "pol", name: "Political Science", faculty: "Social Sciences" },
  { id: "psy", name: "Psychology", faculty: "Social Sciences" },
  { id: "law", name: "Law (LL.B)", faculty: "Law" },
  { id: "mbbs", name: "Medicine & Surgery (MBBS)", faculty: "Clinical Sciences" },
  { id: "nsc", name: "Nursing Science", faculty: "Clinical Sciences" },
  { id: "pht", name: "Physiotherapy", faculty: "Clinical Sciences" },
  { id: "pha", name: "Pharmacy", faculty: "Pharmaceutical Sciences" },
  { id: "arc", name: "Architecture", faculty: "Environmental Sciences" },
  { id: "eng", name: "English & Literary Studies", faculty: "Arts" },
  { id: "his", name: "History & International Studies", faculty: "Arts" },
  { id: "phi", name: "Philosophy", faculty: "Arts" },
  { id: "agr", name: "Agriculture", faculty: "Agriculture" },
  { id: "baf", name: "Banking & Finance", faculty: "Management Sciences" },
  { id: "bot", name: "Botany", faculty: "Science" },
  { id: "mls", name: "Medical Laboratory Science", faculty: "Basic Medical Sciences" },
  { id: "soc", name: "Sociology", faculty: "Social Sciences" },
  { id: "sta", name: "Statistics", faculty: "Science" },
  { id: "zoo", name: "Zoology", faculty: "Science" },
  { id: "edu", name: "Education", faculty: "Education" },
];

// --- Shared general-studies (GST) — taken by virtually every Nigerian student
const GST: CatalogueCourse[] = [
  { code: "GST 101", title: "Use of English I", units: 2, department: "*", level: "100", semester: 1 },
  { code: "GST 102", title: "Use of English II", units: 2, department: "*", level: "100", semester: 2 },
  { code: "GST 103", title: "Nigerian Peoples & Culture", units: 2, department: "*", level: "100", semester: 1 },
  { code: "GST 105", title: "History & Philosophy of Science", units: 2, department: "*", level: "100", semester: 2 },
  { code: "GST 201", title: "Logic, Philosophy & Human Existence", units: 2, department: "*", level: "200", semester: 1 },
  { code: "GST 202", title: "Leadership Skills", units: 2, department: "*", level: "200", semester: 2 },
  { code: "GST 301", title: "Entrepreneurship Studies", units: 2, department: "*", level: "300", semester: 1 },
  { code: "GST 302", title: "Venture Creation and Business Development", units: 2, department: "*", level: "300", semester: 2 },
  { code: "GST 401", title: "Research Methodology", units: 2, department: "*", level: "400", semester: 1 },
  { code: "GST 402", title: "Project Planning and Management", units: 2, department: "*", level: "400", semester: 2 },
];

// Alignment provenance (19 Dec 2026), per department. Source for every
// change below is the NUC CCMAS 2023 volume/programme named here; a URL is
// given only where it was verified live. Where several universities or NUC
// programmes agree on a flagship core course, that consensus course was
// used; where they differ, the NUC programme structure was followed and
// the house code kept. Semester placement is typical where a CCMAS
// structure lists courses by level only.
// - csc: NUC Computing CCMAS 2023, B.Sc Computer Science.
//   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Computing-CCMAS-2023-FINAL.pdf
// - mth, phy, chm, bio, bch, mcb: NUC Sciences CCMAS 2023 programme
//   structures (Mathematics, Physics, Chemistry, Biology, Biochemistry,
//   Microbiology). https://www.nuc.edu.ng/wp-content/uploads/2026/03/Sciences-CCMAS-2023-FINAL.pdf
// - eee, mee, cve, che: NUC Engineering & Technology CCMAS 2023
//   (Electrical, Mechanical incl. MEE structure, Civil CEE and Chemical
//   TCH programmes). https://www.nuc.edu.ng/wp-content/uploads/2026/03/Engineering-Technology-CCMAS-2023-FINAL.pdf
// - acc, bus: NUC Admin & Management CCMAS 2023, Accounting and Business
//   Administration programmes (volume read locally; upload URL not
//   re-verified this run, so none is claimed here).
// - eco, pol, psy: NUC Social Sciences CCMAS 2023.
//   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Social-Sciences-CCMAS-FINAL-2023-A.pdf
// - law: NUC Law CCMAS 2023, LL.B programme (volume read locally; no URL
//   claimed beyond the volume name).
// - mbbs: NUC Medicine & Dentistry CCMAS 2023, MBBS programme.
//   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Medicine-and-Dentistry-CCMAS-2023-FINAL.pdf
// - nsc, pht, mls: NUC Allied Health Sciences CCMAS 2023.
//   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Allied-Health-Sciences-2023.pdf
// - pha: NUC Pharmacy CCMAS 2023, B.Pharm programme (volume read locally;
//   no URL claimed beyond the volume name).
// - arc: NUC Architecture CCMAS 2023, B.Sc Architecture.
//   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Architecture-CCMAS-2023-FINAL.pdf
// - eng, his, phi: NUC Arts CCMAS 2023 (English, History and B.A
//   Philosophy PHL programme structures).
//   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Arts-CCMAS-2023-FINAL.pdf
// - mac: NUC Communication & Media CCMAS 2023, B.Sc Mass Communication
//   (MCM programme structure; volume read locally, no URL claimed).
// - edu: NUC Education CCMAS 2023, Category A/B foundation and common
//   education courses, incl. EDU 101 (volume read locally, no URL claimed).
// - agr, baf, bot, soc, sta, zoo: unchanged this pass; their published
//   outline provenance from the restore pass stands in the comments at
//   their course blocks below.
// --- Department-specific courses (compact, representative core list) ---
const DEPT_COURSES: CatalogueCourse[] = [
  // Computer Science
  { code: "CSC 101", title: "Intro to Computer Science", units: 3, department: "csc", level: "100", semester: 1 },
  { code: "CSC 102", title: "Intro to Problem Solving", units: 3, department: "csc", level: "100", semester: 2 },
  { code: "MTH 101", title: "Elementary Mathematics I", units: 3, department: "csc", level: "100", semester: 1 },
  { code: "MTH 102", title: "Elementary Mathematics II", units: 3, department: "csc", level: "100", semester: 2 },
  { code: "PHY 101", title: "General Physics I", units: 3, department: "csc", level: "100", semester: 1 },
  { code: "CSC 201", title: "Computer Programming I (C)", units: 3, department: "csc", level: "200", semester: 1 },
  { code: "CSC 202", title: "Computer Programming II (Java)", units: 3, department: "csc", level: "200", semester: 2 },
  { code: "CSC 203", title: "Discrete Structures", units: 3, department: "csc", level: "200", semester: 1 },
  { code: "CSC 204", title: "Digital Logic Design", units: 3, department: "csc", level: "200", semester: 2 },
  { code: "CSC 301", title: "Data Structures & Algorithms", units: 3, department: "csc", level: "300", semester: 1 },
  { code: "CSC 302", title: "Operating Systems", units: 3, department: "csc", level: "300", semester: 2 },
  { code: "CSC 303", title: "Database Management Systems", units: 3, department: "csc", level: "300", semester: 1 },
  { code: "CSC 304", title: "Computer Architecture", units: 3, department: "csc", level: "300", semester: 2 },
  { code: "CSC 305", title: "System Analysis & Design", units: 3, department: "csc", level: "300", semester: 1 },
  { code: "CSC 401", title: "Software Engineering", units: 3, department: "csc", level: "400", semester: 1 },
  { code: "CSC 402", title: "Artificial Intelligence", units: 3, department: "csc", level: "400", semester: 2 },
  { code: "CSC 403", title: "Computer Networks", units: 3, department: "csc", level: "400", semester: 1 },
  { code: "CSC 404", title: "Web Technologies", units: 3, department: "csc", level: "400", semester: 2 },
  { code: "CSC 432", title: "Distributed Computing Systems", units: 3, department: "csc", level: "400", semester: 2 },
  { code: "CSC 499", title: "Final Year Project", units: 6, department: "csc", level: "400", semester: 1 },

  // Mathematics
  { code: "MTH 101", title: "Elementary Mathematics I", units: 3, department: "mth", level: "100", semester: 1 },
  { code: "MTH 102", title: "Elementary Mathematics II", units: 3, department: "mth", level: "100", semester: 2 },
  { code: "MTH 103", title: "Vectors, Geometry & Dynamics", units: 3, department: "mth", level: "100", semester: 1 },
  { code: "MTH 201", title: "Mathematical Methods I", units: 3, department: "mth", level: "200", semester: 1 },
  { code: "MTH 202", title: "Linear Algebra I", units: 3, department: "mth", level: "200", semester: 2 },
  { code: "MTH 205", title: "Linear Algebra II", units: 3, department: "mth", level: "200", semester: 2 },
  { code: "MTH 203", title: "Sets, Logic & Algebra", units: 3, department: "mth", level: "200", semester: 1 },
  { code: "MTH 301", title: "Real Analysis", units: 3, department: "mth", level: "300", semester: 1 },
  { code: "MTH 302", title: "Complex Analysis", units: 3, department: "mth", level: "300", semester: 2 },
  { code: "MTH 303", title: "Abstract Algebra", units: 3, department: "mth", level: "300", semester: 1 },
  { code: "MTH 401", title: "Functional Analysis", units: 3, department: "mth", level: "400", semester: 1 },
  { code: "MTH 402", title: "Numerical Analysis", units: 3, department: "mth", level: "400", semester: 2 },
  { code: "MTH 499", title: "Project", units: 6, department: "mth", level: "400", semester: 1 },

  // Physics
  { code: "PHY 101", title: "General Physics I (Mechanics)", units: 3, department: "phy", level: "100", semester: 1 },
  { code: "PHY 102", title: "General Physics II (E&M)", units: 3, department: "phy", level: "100", semester: 2 },
  { code: "PHY 103", title: "Practical Physics I", units: 1, department: "phy", level: "100", semester: 1 },
  { code: "PHY 201", title: "Mechanics & Properties of Matter", units: 3, department: "phy", level: "200", semester: 1 },
  { code: "PHY 202", title: "Thermal Physics", units: 3, department: "phy", level: "200", semester: 2 },
  { code: "PHY 203", title: "Electromagnetism", units: 3, department: "phy", level: "200", semester: 1 },
  { code: "PHY 301", title: "Quantum Mechanics I", units: 3, department: "phy", level: "300", semester: 1 },
  { code: "PHY 302", title: "Atomic & Nuclear Physics", units: 3, department: "phy", level: "300", semester: 2 },
  { code: "PHY 303", title: "Electronics", units: 3, department: "phy", level: "300", semester: 1 },
  { code: "PHY 304", title: "Electromagnetic Waves and Optics", units: 3, department: "phy", level: "300", semester: 2 },
  { code: "PHY 401", title: "Solid State Physics", units: 3, department: "phy", level: "400", semester: 1 },
  { code: "PHY 499", title: "Project", units: 6, department: "phy", level: "400", semester: 2 },

  // Chemistry
  { code: "CHM 101", title: "General Chemistry I", units: 3, department: "chm", level: "100", semester: 1 },
  { code: "CHM 102", title: "General Chemistry II", units: 3, department: "chm", level: "100", semester: 2 },
  { code: "CHM 103", title: "Practical Chemistry", units: 1, department: "chm", level: "100", semester: 1 },
  { code: "CHM 201", title: "Organic Chemistry I", units: 3, department: "chm", level: "200", semester: 1 },
  { code: "CHM 202", title: "Physical Chemistry I", units: 3, department: "chm", level: "200", semester: 2 },
  { code: "CHM 203", title: "Inorganic Chemistry I", units: 3, department: "chm", level: "200", semester: 1 },
  { code: "CHM 213", title: "Analytical Chemistry I", units: 2, department: "chm", level: "200", semester: 2 },
  { code: "CHM 301", title: "Organic Chemistry II", units: 3, department: "chm", level: "300", semester: 1 },
  { code: "CHM 302", title: "Analytical Chemistry", units: 3, department: "chm", level: "300", semester: 2 },
  { code: "CHM 401", title: "Industrial Chemistry", units: 3, department: "chm", level: "400", semester: 1 },
  { code: "CHM 499", title: "Project", units: 6, department: "chm", level: "400", semester: 2 },

  // Biology
  { code: "BIO 101", title: "General Biology I", units: 3, department: "bio", level: "100", semester: 1 },
  { code: "BIO 102", title: "General Biology II", units: 3, department: "bio", level: "100", semester: 2 },
  { code: "BIO 201", title: "General Physiology", units: 3, department: "bio", level: "200", semester: 1 },
  { code: "BIO 202", title: "Genetics I", units: 3, department: "bio", level: "200", semester: 2 },
  { code: "BIO 301", title: "Ecology", units: 3, department: "bio", level: "300", semester: 1 },
  { code: "BIO 302", title: "Cell Biology", units: 3, department: "bio", level: "300", semester: 2 },
  { code: "BIO 401", title: "Evolution", units: 3, department: "bio", level: "400", semester: 1 },
  { code: "BIO 414", title: "Molecular Biology", units: 3, department: "bio", level: "400", semester: 2 },
  { code: "BIO 499", title: "Project", units: 6, department: "bio", level: "400", semester: 2 },

  // Biochemistry
  { code: "BCH 101", title: "Introductory Biochemistry I", units: 3, department: "bch", level: "100", semester: 1 },
  { code: "BCH 102", title: "Introductory Biochemistry II", units: 3, department: "bch", level: "100", semester: 2 },
  { code: "BCH 201", title: "General Biochemistry I", units: 3, department: "bch", level: "200", semester: 1 },
  { code: "BCH 202", title: "General Biochemistry II", units: 3, department: "bch", level: "200", semester: 2 },
  { code: "BCH 301", title: "Enzymology", units: 3, department: "bch", level: "300", semester: 1 },
  { code: "BCH 302", title: "Metabolism of Carbohydrates", units: 3, department: "bch", level: "300", semester: 2 },
  { code: "BCH 303", title: "Protein Chemistry", units: 3, department: "bch", level: "300", semester: 1 },
  { code: "BCH 305", title: "Structure and Functions of Nucleic Acids", units: 3, department: "bch", level: "300", semester: 2 },
  { code: "BCH 401", title: "Molecular Biology", units: 3, department: "bch", level: "400", semester: 1 },
  { code: "BCH 402", title: "Clinical Biochemistry", units: 3, department: "bch", level: "400", semester: 2 },
  { code: "BCH 499", title: "Project", units: 6, department: "bch", level: "400", semester: 1 },

  // Microbiology
  { code: "MCB 101", title: "Introductory Microbiology", units: 3, department: "mcb", level: "100", semester: 2 },
  { code: "MCB 102", title: "Microbiology Laboratory Methods and Biosafety", units: 2, department: "mcb", level: "100", semester: 1 },
  { code: "MCB 201", title: "General Microbiology", units: 3, department: "mcb", level: "200", semester: 2 },
  { code: "MCB 202", title: "Microbial Physiology", units: 3, department: "mcb", level: "200", semester: 1 },
  { code: "MCB 301", title: "Medical Microbiology", units: 3, department: "mcb", level: "300", semester: 1 },
  { code: "MCB 302", title: "Food Microbiology", units: 3, department: "mcb", level: "300", semester: 2 },
  { code: "MCB 303", title: "Virology", units: 3, department: "mcb", level: "300", semester: 1 },
  { code: "MCB 401", title: "Industrial Microbiology", units: 3, department: "mcb", level: "400", semester: 1 },
  { code: "MCB 424", title: "Microbial Physiology & Metabolism", units: 3, department: "mcb", level: "400", semester: 2 },
  { code: "MCB 499", title: "Project", units: 6, department: "mcb", level: "400", semester: 2 },

  // Electrical / Electronic Engineering
  { code: "EEE 101", title: "Introduction to Electrical Engineering I: DC Circuits and Measurement", units: 3, department: "eee", level: "100", semester: 1 },
  { code: "EEE 102", title: "Introduction to Electrical Engineering II: AC Fundamentals and Workshop Practice", units: 3, department: "eee", level: "100", semester: 2 },
  { code: "EEE 201", title: "Applied Electricity I", units: 3, department: "eee", level: "200", semester: 1 },
  { code: "EEE 202", title: "Workshop Practice", units: 2, department: "eee", level: "200", semester: 2 },
  { code: "EEE 301", title: "Circuit Theory I", units: 3, department: "eee", level: "300", semester: 1 },
  { code: "EEE 302", title: "Electromagnetic Fields", units: 3, department: "eee", level: "300", semester: 2 },
  { code: "EEE 303", title: "Analogue Electronic Circuits I", units: 3, department: "eee", level: "300", semester: 1 },
  { code: "EEE 322", title: "Digital Electronic Circuits", units: 3, department: "eee", level: "300", semester: 2 },
  { code: "EEE 304", title: "Measurement & Instrumentation", units: 3, department: "eee", level: "300", semester: 2 },
  { code: "EEE 401", title: "Control Systems Engineering", units: 3, department: "eee", level: "400", semester: 1 },
  { code: "EEE 402", title: "Communication Principles", units: 3, department: "eee", level: "400", semester: 2 },
  { code: "EEE 403", title: "Power Systems I", units: 3, department: "eee", level: "400", semester: 1 },
  { code: "EEE 501", title: "Digital Signal Processing", units: 3, department: "eee", level: "500", semester: 1 },
  { code: "EEE 502", title: "Power Electronics", units: 3, department: "eee", level: "500", semester: 2 },
  { code: "EEE 599", title: "Final Year Project", units: 6, department: "eee", level: "500", semester: 1 },

  // Mechanical Engineering
  { code: "MEE 101", title: "Introduction to Mechanical Engineering", units: 3, department: "mee", level: "100", semester: 1 },
  { code: "MEE 102", title: "Engineering Drawing and Design Basics", units: 2, department: "mee", level: "100", semester: 2 },
  { code: "MEE 201", title: "Engineering Materials", units: 3, department: "mee", level: "200", semester: 1 },
  { code: "MEE 202", title: "Workshop Technology", units: 2, department: "mee", level: "200", semester: 2 },
  { code: "MEE 301", title: "Thermodynamics I", units: 3, department: "mee", level: "300", semester: 1 },
  { code: "MEE 302", title: "Mechanics of Machines", units: 3, department: "mee", level: "300", semester: 2 },
  { code: "MEE 303", title: "Fluid Mechanics I", units: 3, department: "mee", level: "300", semester: 1 },
  { code: "MEE 401", title: "Heat Transfer", units: 3, department: "mee", level: "400", semester: 1 },
  { code: "MEE 402", title: "Machine Design", units: 3, department: "mee", level: "400", semester: 2 },
  { code: "MEE 404", title: "Applied Fluid Mechanics", units: 2, department: "mee", level: "400", semester: 2 },
  { code: "MEE 501", title: "Automobile Engineering", units: 3, department: "mee", level: "500", semester: 1 },
  { code: "MEE 599", title: "Final Year Project", units: 6, department: "mee", level: "500", semester: 2 },

  // Civil Engineering
  { code: "CVE 101", title: "Introduction to Civil Engineering", units: 3, department: "cve", level: "100", semester: 1 },
  { code: "CVE 102", title: "Civil Engineering Materials and Construction Basics", units: 3, department: "cve", level: "100", semester: 2 },
  { code: "CVE 201", title: "Civil Engineering Drawing", units: 2, department: "cve", level: "200", semester: 1 },
  { code: "CVE 202", title: "Engineering Materials and Construction", units: 3, department: "cve", level: "200", semester: 2 },
  { code: "CVE 301", title: "Strength of Materials", units: 3, department: "cve", level: "300", semester: 1 },
  { code: "CVE 302", title: "Surveying I", units: 3, department: "cve", level: "300", semester: 2 },
  { code: "CVE 303", title: "Soil Mechanics", units: 3, department: "cve", level: "300", semester: 1 },
  { code: "CVE 304", title: "Engineering Surveying and Photogrammetry I", units: 3, department: "cve", level: "300", semester: 2 },
  { code: "CVE 401", title: "Structural Analysis", units: 3, department: "cve", level: "400", semester: 1 },
  { code: "CVE 402", title: "Reinforced Concrete Design", units: 3, department: "cve", level: "400", semester: 2 },
  { code: "CVE 501", title: "Highway Engineering", units: 3, department: "cve", level: "500", semester: 1 },
  { code: "CVE 599", title: "Final Year Project", units: 6, department: "cve", level: "500", semester: 2 },

  // Chemical Engineering
  { code: "CHE 101", title: "Introduction to Chemical Engineering", units: 3, department: "che", level: "100", semester: 1 },
  { code: "CHE 102", title: "Process Concepts and Laboratory Safety", units: 2, department: "che", level: "100", semester: 2 },
  { code: "CHE 201", title: "Material and Energy Balances", units: 3, department: "che", level: "200", semester: 1 },
  { code: "CHE 202", title: "Fluid Mechanics", units: 3, department: "che", level: "200", semester: 2 },
  { code: "CHE 301", title: "Chemical Process Principles", units: 3, department: "che", level: "300", semester: 1 },
  { code: "CHE 302", title: "Chemical Engineering Thermodynamics", units: 3, department: "che", level: "300", semester: 2 },
  { code: "CHE 303", title: "Separation Processes I", units: 2, department: "che", level: "300", semester: 1 },
  { code: "CHE 401", title: "Transport Phenomena", units: 3, department: "che", level: "400", semester: 1 },
  { code: "CHE 402", title: "Reactor Design", units: 3, department: "che", level: "400", semester: 2 },
  { code: "CHE 501", title: "Process Control", units: 3, department: "che", level: "500", semester: 1 },
  { code: "CHE 599", title: "Final Year Project", units: 6, department: "che", level: "500", semester: 2 },

  // Accounting
  { code: "ACC 101", title: "Intro to Financial Accounting I", units: 3, department: "acc", level: "100", semester: 1 },
  { code: "ACC 102", title: "Intro to Financial Accounting II", units: 3, department: "acc", level: "100", semester: 2 },
  { code: "ACC 201", title: "Financial Accounting", units: 3, department: "acc", level: "200", semester: 1 },
  { code: "ACC 202", title: "Cost Accounting", units: 3, department: "acc", level: "200", semester: 2 },
  { code: "ACC 301", title: "Advanced Financial Accounting", units: 3, department: "acc", level: "300", semester: 2 },
  { code: "ACC 302", title: "Management Accounting", units: 3, department: "acc", level: "300", semester: 2 },
  { code: "ACC 303", title: "Taxation I", units: 3, department: "acc", level: "300", semester: 1 },
  { code: "ACC 304", title: "Auditing I", units: 3, department: "acc", level: "300", semester: 2 },
  { code: "ACC 308", title: "Public Sector Accounting & Reporting", units: 3, department: "acc", level: "300", semester: 2 },
  { code: "ACC 401", title: "Public Sector Accounting", units: 3, department: "acc", level: "400", semester: 1 },
  { code: "ACC 402", title: "Advanced Auditing", units: 3, department: "acc", level: "400", semester: 2 },
  { code: "ACC 403", title: "Forensic Accounting", units: 3, department: "acc", level: "400", semester: 1 },
  { code: "ACC 499", title: "Research Project", units: 6, department: "acc", level: "400", semester: 2 },

  // Business Administration
  { code: "BUS 101", title: "Intro to Business", units: 3, department: "bus", level: "100", semester: 1 },
  { code: "BUS 102", title: "Business Environment and Economic Systems", units: 3, department: "bus", level: "100", semester: 2 },
  { code: "BUS 201", title: "Principles of Business Administration I", units: 3, department: "bus", level: "200", semester: 2 },
  { code: "BUS 202", title: "Business Communication", units: 2, department: "bus", level: "200", semester: 1 },
  { code: "BUS 301", title: "Marketing Management", units: 3, department: "bus", level: "300", semester: 1 },
  { code: "BUS 302", title: "Human Resource Management", units: 3, department: "bus", level: "300", semester: 2 },
  { code: "BUS 303", title: "Production and Operations Management", units: 3, department: "bus", level: "300", semester: 1 },
  { code: "BUS 401", title: "Strategic Management", units: 3, department: "bus", level: "400", semester: 1 },
  { code: "BUS 402", title: "Entrepreneurship Development", units: 3, department: "bus", level: "400", semester: 2 },
  { code: "BUS 499", title: "Research Project", units: 6, department: "bus", level: "400", semester: 1 },

  // Economics
  { code: "ECO 101", title: "Principles of Economics I (Micro)", units: 3, department: "eco", level: "100", semester: 1 },
  { code: "ECO 102", title: "Principles of Economics II (Macro)", units: 3, department: "eco", level: "100", semester: 2 },
  { code: "ECO 201", title: "Microeconomic Theory I", units: 3, department: "eco", level: "200", semester: 2 },
  { code: "ECO 202", title: "Macroeconomic Theory I", units: 3, department: "eco", level: "200", semester: 2 },
  { code: "ECO 203", title: "Statistics for Economists", units: 3, department: "eco", level: "200", semester: 1 },
  { code: "ECO 301", title: "Intermediate Microeconomics", units: 3, department: "eco", level: "300", semester: 1 },
  { code: "ECO 302", title: "Intermediate Macroeconomics", units: 3, department: "eco", level: "300", semester: 2 },
  { code: "ECO 303", title: "Econometrics I", units: 3, department: "eco", level: "300", semester: 1 },
  { code: "ECO 401", title: "Development Economics", units: 3, department: "eco", level: "400", semester: 1 },
  { code: "ECO 402", title: "International Economics", units: 3, department: "eco", level: "400", semester: 2 },
  { code: "ECO 403", title: "Advanced Macroeconomics I", units: 3, department: "eco", level: "400", semester: 1 },
  { code: "ECO 499", title: "Project", units: 6, department: "eco", level: "400", semester: 1 },

  // Mass Communication
  { code: "MAC 101", title: "Intro to Mass Communication", units: 2, department: "mac", level: "100", semester: 1 },
  { code: "MAC 102", title: "Writing for the Mass Media", units: 2, department: "mac", level: "100", semester: 2 },
  { code: "MAC 107", title: "Introduction to Photojournalism", units: 2, department: "mac", level: "100", semester: 1 },
  { code: "MAC 201", title: "News Writing & Reporting", units: 3, department: "mac", level: "200", semester: 1 },
  { code: "MAC 202", title: "Theories of Mass Communication", units: 3, department: "mac", level: "200", semester: 2 },
  { code: "MAC 203", title: "African Communication Systems", units: 2, department: "mac", level: "200", semester: 1 },
  { code: "MAC 301", title: "Editing & Graphics of Communication", units: 3, department: "mac", level: "300", semester: 1 },
  { code: "MAC 302", title: "Broadcast Journalism", units: 3, department: "mac", level: "300", semester: 2 },
  { code: "MAC 303", title: "Public Relations", units: 3, department: "mac", level: "300", semester: 1 },
  { code: "MAC 304", title: "Advertising", units: 3, department: "mac", level: "300", semester: 2 },
  { code: "MAC 401", title: "Media Law & Ethics", units: 3, department: "mac", level: "400", semester: 1 },
  { code: "MAC 402", title: "Development Communication", units: 3, department: "mac", level: "400", semester: 2 },
  { code: "MAC 499", title: "Research Project", units: 6, department: "mac", level: "400", semester: 1 },

  // Political Science
  { code: "POL 101", title: "Intro to Political Science", units: 3, department: "pol", level: "100", semester: 1 },
  { code: "POL 102", title: "Comparative Government Systems", units: 3, department: "pol", level: "100", semester: 2 },
  { code: "POL 105", title: "Nigerian Constitutional Development", units: 3, department: "pol", level: "100", semester: 2 },
  { code: "POL 201", title: "Nigerian Government & Politics", units: 3, department: "pol", level: "200", semester: 1 },
  { code: "POL 202", title: "Intro to Political Analysis", units: 3, department: "pol", level: "200", semester: 2 },
  { code: "POL 301", title: "Political Theory", units: 3, department: "pol", level: "300", semester: 1 },
  { code: "POL 302", title: "Comparative Politics", units: 3, department: "pol", level: "300", semester: 2 },
  { code: "POL 303", title: "International Relations", units: 3, department: "pol", level: "300", semester: 1 },
  { code: "POL 401", title: "Nigerian Foreign Policy", units: 3, department: "pol", level: "400", semester: 1 },
  { code: "POL 499", title: "Project", units: 6, department: "pol", level: "400", semester: 2 },

  // Psychology
  { code: "PSY 101", title: "Intro to Psychology", units: 3, department: "psy", level: "100", semester: 2 },
  { code: "PSY 102", title: "Learning Processes I", units: 3, department: "psy", level: "100", semester: 1 },
  { code: "PSY 105", title: "Ethics in Psychology", units: 2, department: "psy", level: "100", semester: 1 },
  { code: "PSY 201", title: "Developmental Psychology", units: 3, department: "psy", level: "200", semester: 1 },
  { code: "PSY 202", title: "Social Psychology", units: 3, department: "psy", level: "200", semester: 2 },
  { code: "PSY 301", title: "Abnormal Psychology", units: 3, department: "psy", level: "300", semester: 1 },
  { code: "PSY 302", title: "Cognitive Psychology", units: 3, department: "psy", level: "300", semester: 2 },
  { code: "PSY 401", title: "Clinical Psychology", units: 3, department: "psy", level: "400", semester: 1 },
  { code: "PSY 499", title: "Project", units: 6, department: "psy", level: "400", semester: 2 },

  // Law
  { code: "LAW 101", title: "Legal Methods", units: 4, department: "law", level: "100", semester: 1 },
  { code: "LAW 102", title: "Nigerian Legal System I", units: 3, department: "law", level: "100", semester: 2 },
  { code: "LAW 201", title: "Constitutional Law I", units: 4, department: "law", level: "200", semester: 1 },
  { code: "LAW 202", title: "Law of Contract I", units: 4, department: "law", level: "200", semester: 2 },
  { code: "LAW 203", title: "Law of Torts I", units: 4, department: "law", level: "200", semester: 1 },
  { code: "LAW 204", title: "Law of Contract II", units: 4, department: "law", level: "200", semester: 2 },
  { code: "LAW 301", title: "Criminal Law", units: 4, department: "law", level: "300", semester: 1 },
  { code: "LAW 302", title: "Equity & Trusts", units: 4, department: "law", level: "300", semester: 2 },
  { code: "LAW 303", title: "Land Law I", units: 4, department: "law", level: "300", semester: 1 },
  { code: "LAW 304", title: "Commercial Law", units: 4, department: "law", level: "300", semester: 2 },
  { code: "LAW 401", title: "Evidence", units: 4, department: "law", level: "400", semester: 1 },
  { code: "LAW 402", title: "Jurisprudence", units: 4, department: "law", level: "400", semester: 2 },
  { code: "LAW 403", title: "Company Law", units: 4, department: "law", level: "400", semester: 1 },
  { code: "LAW 501", title: "Family Law", units: 3, department: "law", level: "500", semester: 1 },
  { code: "LAW 502", title: "Conflict of Laws", units: 3, department: "law", level: "500", semester: 2 },
  { code: "LAW 599", title: "Long Essay", units: 6, department: "law", level: "500", semester: 1 },

  // MBBS
  { code: "ANA 101", title: "Gross Anatomy Foundations I", units: 4, department: "mbbs", level: "100", semester: 1 },
  { code: "PHS 101", title: "Human Physiology Foundations I", units: 4, department: "mbbs", level: "100", semester: 2 },
  { code: "ANA 201", title: "Gross Anatomy", units: 4, department: "mbbs", level: "200", semester: 1 },
  { code: "PHS 201", title: "Medical Physiology", units: 4, department: "mbbs", level: "200", semester: 2 },
  { code: "BCM 201", title: "Medical Biochemistry", units: 4, department: "mbbs", level: "200", semester: 1 },
  { code: "PAT 301", title: "General Pathology", units: 4, department: "mbbs", level: "300", semester: 1 },
  { code: "PAT 302", title: "General Pathology I", units: 4, department: "mbbs", level: "300", semester: 2 },
  { code: "PHA 301", title: "Pharmacology", units: 4, department: "mbbs", level: "300", semester: 2 },
  { code: "MCB 301", title: "Medical Microbiology", units: 4, department: "mbbs", level: "300", semester: 1 },
  { code: "MED 401", title: "Internal Medicine", units: 6, department: "mbbs", level: "400", semester: 1 },
  { code: "SUR 401", title: "Surgery", units: 6, department: "mbbs", level: "400", semester: 2 },
  { code: "OBG 501", title: "Obstetrics & Gynaecology", units: 6, department: "mbbs", level: "500", semester: 1 },
  { code: "PAE 501", title: "Paediatrics", units: 6, department: "mbbs", level: "500", semester: 2 },
  { code: "PSM 601", title: "Community Medicine", units: 6, department: "mbbs", level: "600", semester: 1 },

  // Physiotherapy
  { code: "PHT 101", title: "Introduction to Physiotherapy", units: 3, department: "pht", level: "100", semester: 1 },
  { code: "PHT 102", title: "Movement and Exercise Foundations", units: 3, department: "pht", level: "100", semester: 2 },
  { code: "PHT 201", title: "Functional Anatomy and Kinesiology I", units: 3, department: "pht", level: "200", semester: 1 },
  { code: "PHT 202", title: "Foundations of Physiotherapy", units: 3, department: "pht", level: "200", semester: 2 },
  { code: "PHT 203", title: "Human Physiology for Physiotherapy", units: 3, department: "pht", level: "200", semester: 1 },
  { code: "PHT 301", title: "Musculoskeletal Physiotherapy I", units: 4, department: "pht", level: "300", semester: 1 },
  { code: "PHT 302", title: "Neurological Physiotherapy I", units: 4, department: "pht", level: "300", semester: 2 },
  { code: "PHT 303", title: "Exercise Therapy", units: 3, department: "pht", level: "300", semester: 1 },
  { code: "PHT 401", title: "Cardiorespiratory Physiotherapy", units: 4, department: "pht", level: "400", semester: 1 },
  { code: "PHT 402", title: "Paediatric Physiotherapy", units: 3, department: "pht", level: "400", semester: 2 },
  { code: "PHT 403", title: "Sports and Recreational Physiotherapy", units: 4, department: "pht", level: "400", semester: 1 },
  { code: "PHT 404", title: "Oncology Physiotherapy", units: 3, department: "pht", level: "400", semester: 1 },
  { code: "PHT 405", title: "Women's Health Physiotherapy", units: 3, department: "pht", level: "400", semester: 2 },
  { code: "PHT 406", title: "Paediatric Physiotherapy II", units: 3, department: "pht", level: "400", semester: 1 },
  { code: "PHT 407", title: "Neurological Physiotherapy II", units: 4, department: "pht", level: "400", semester: 2 },
  { code: "PHT 408", title: "Orthopaedic Physiotherapy", units: 4, department: "pht", level: "400", semester: 1 },
  { code: "PHT 409", title: "Geriatric Physiotherapy", units: 3, department: "pht", level: "400", semester: 2 },
  { code: "PHT 501", title: "Community-Based Rehabilitation", units: 3, department: "pht", level: "500", semester: 1 },
  { code: "PHT 502", title: "Clinical Practice and Rehabilitation", units: 4, department: "pht", level: "500", semester: 2 },

  // Nursing
  { code: "NSC 101", title: "Introduction to Nursing Profession", units: 3, department: "nsc", level: "100", semester: 1 },
  { code: "NSC 102", title: "Human Biology for Nurses", units: 3, department: "nsc", level: "100", semester: 2 },
  { code: "NSC 201", title: "Foundations of Nursing", units: 3, department: "nsc", level: "200", semester: 1 },
  { code: "NSC 202", title: "Anatomy for Nurses", units: 3, department: "nsc", level: "200", semester: 2 },
  { code: "NSC 301", title: "Medical & Surgical Nursing I", units: 4, department: "nsc", level: "300", semester: 1 },
  { code: "NSC 302", title: "Maternal & Child Health", units: 4, department: "nsc", level: "300", semester: 2 },
  { code: "NSC 401", title: "Mental Health Nursing", units: 3, department: "nsc", level: "400", semester: 1 },
  { code: "NSC 402", title: "Community Health Nursing", units: 4, department: "nsc", level: "400", semester: 2 },
  { code: "NSC 409", title: "Research Methodology", units: 3, department: "nsc", level: "400", semester: 2 },
  { code: "NSC 501", title: "Nursing Management", units: 3, department: "nsc", level: "500", semester: 1 },
  { code: "NSC 599", title: "Research Project", units: 6, department: "nsc", level: "500", semester: 2 },

  // Pharmacy
  { code: "PHA 101", title: "Introduction to Pharmacy I", units: 3, department: "pha", level: "100", semester: 1 },
  { code: "PHA 102", title: "Introduction to Pharmacy II: Drug Sources and Healthcare Systems", units: 3, department: "pha", level: "100", semester: 2 },
  { code: "PCG 201", title: "Pharmacognosy I", units: 3, department: "pha", level: "200", semester: 1 },
  { code: "PCH 201", title: "Pharmaceutical Chemistry I", units: 3, department: "pha", level: "200", semester: 2 },
  { code: "PCH 302", title: "Organic Pharmaceutical Chemistry II", units: 3, department: "pha", level: "300", semester: 2 },
  { code: "PCT 301", title: "Pharmaceutics I", units: 3, department: "pha", level: "300", semester: 1 },
  { code: "PCL 301", title: "Pharmacology I", units: 3, department: "pha", level: "300", semester: 2 },
  { code: "PCT 401", title: "Pharmaceutics II", units: 3, department: "pha", level: "400", semester: 1 },
  { code: "PCL 401", title: "Pharmacology II", units: 3, department: "pha", level: "400", semester: 2 },
  { code: "CPH 501", title: "Clinical Pharmacy", units: 4, department: "pha", level: "500", semester: 1 },
  { code: "PHA 599", title: "Project", units: 6, department: "pha", level: "500", semester: 2 },

  // Architecture
  { code: "ARC 101", title: "Intro to Architecture", units: 2, department: "arc", level: "100", semester: 1 },
  { code: "ARC 102", title: "Basic Design and Visual Communication", units: 2, department: "arc", level: "100", semester: 2 },
  { code: "ARC 201", title: "Architectural Design I", units: 4, department: "arc", level: "200", semester: 1 },
  { code: "ARC 202", title: "History of Architecture", units: 2, department: "arc", level: "200", semester: 2 },
  { code: "ARC 301", title: "Architectural Design III", units: 4, department: "arc", level: "300", semester: 1 },
  { code: "ARC 302", title: "Building Construction", units: 3, department: "arc", level: "300", semester: 2 },
  { code: "ARC 401", title: "Architectural Design V", units: 5, department: "arc", level: "400", semester: 1 },
  { code: "ARC 402", title: "Professional Practice and Building Services", units: 3, department: "arc", level: "400", semester: 2 },
  { code: "ARC 403", title: "Building Services", units: 3, department: "arc", level: "400", semester: 2 },
  { code: "ARC 501", title: "Urban Design", units: 3, department: "arc", level: "500", semester: 1 },
  { code: "ARC 599", title: "Thesis", units: 6, department: "arc", level: "500", semester: 2 },

  // English
  { code: "ENG 101", title: "Intro to Literature", units: 2, department: "eng", level: "100", semester: 1 },
  { code: "ENG 102", title: "Intro to English Grammar", units: 2, department: "eng", level: "100", semester: 2 },
  { code: "ENG 201", title: "African Literature", units: 3, department: "eng", level: "200", semester: 1 },
  { code: "ENG 202", title: "Phonetics & Phonology", units: 3, department: "eng", level: "200", semester: 2 },
  { code: "ENG 207", title: "Varieties of English", units: 2, department: "eng", level: "200", semester: 2 },
  { code: "ENG 301", title: "Shakespeare", units: 3, department: "eng", level: "300", semester: 1 },
  { code: "ENG 302", title: "Morphology and Syntax", units: 3, department: "eng", level: "300", semester: 2 },
  { code: "ENG 401", title: "Literary Criticism", units: 3, department: "eng", level: "400", semester: 1 },
  { code: "ENG 499", title: "Long Essay", units: 6, department: "eng", level: "400", semester: 2 },

  // History
  { code: "HIS 101", title: "Intro to History", units: 3, department: "his", level: "100", semester: 1 },
  { code: "HIS 102", title: "Historical Methods and Sources", units: 3, department: "his", level: "100", semester: 2 },
  { code: "HIS 105", title: "Major World Civilisations", units: 2, department: "his", level: "100", semester: 2 },
  { code: "HIS 201", title: "History of Nigeria", units: 3, department: "his", level: "200", semester: 1 },
  { code: "HIS 202", title: "History of West Africa", units: 3, department: "his", level: "200", semester: 2 },
  { code: "HIS 301", title: "African Diaspora", units: 3, department: "his", level: "300", semester: 1 },
  { code: "HIS 302", title: "African Nationalism and Liberation Movements", units: 3, department: "his", level: "300", semester: 2 },
  { code: "HIS 401", title: "Diplomatic History", units: 3, department: "his", level: "400", semester: 1 },
  { code: "HIS 499", title: "Long Essay", units: 6, department: "his", level: "400", semester: 2 },

  // Philosophy — cross-checked 19 Dec 2026 against NUC CCMAS Arts 2023,
  // B.A. Philosophy global structure (PHL-prefixed core: introduction,
  // arguments/critical thinking, ethics, epistemology, metaphysics,
  // social/political philosophy, African philosophy, contemporary
  // philosophy, philosophy of science, long essay). The PHI prefix and
  // level spread below are retained from the original AugurEdu source;
  // the titles cover the same core branches, with typical semesters.
  // Source: https://www.nuc.edu.ng/wp-content/uploads/2026/03/Arts-CCMAS-2023-FINAL.pdf
  { code: "PHI 101", title: "Introduction to Philosophy", units: 3, department: "phi", level: "100", semester: 1 },
  { code: "PHI 102", title: "Logic & Critical Thinking", units: 3, department: "phi", level: "100", semester: 2 },
  { code: "PHI 104", title: "History of Philosophy", units: 3, department: "phi", level: "100", semester: 2 },
  { code: "PHI 201", title: "Ethics", units: 3, department: "phi", level: "200", semester: 1 },
  { code: "PHI 202", title: "Metaphysics", units: 3, department: "phi", level: "200", semester: 2 },
  { code: "PHI 301", title: "Epistemology", units: 3, department: "phi", level: "300", semester: 1 },
  { code: "PHI 302", title: "Political Philosophy", units: 3, department: "phi", level: "300", semester: 2 },
  { code: "PHI 303", title: "African Philosophy", units: 3, department: "phi", level: "300", semester: 1 },
  { code: "PHI 401", title: "Contemporary Philosophy", units: 3, department: "phi", level: "400", semester: 1 },
  { code: "PHI 402", title: "Philosophy of Science", units: 3, department: "phi", level: "400", semester: 2 },
  { code: "PHI 499", title: "Research Project", units: 6, department: "phi", level: "400", semester: 2 },

  // Education
  { code: "EDU 101", title: "Introduction to Teaching and Foundations of Education", units: 2, department: "edu", level: "100", semester: 1 },
  { code: "EDU 102", title: "History and Philosophy of Education", units: 2, department: "edu", level: "100", semester: 2 },
  { code: "EDU 201", title: "Educational Psychology", units: 3, department: "edu", level: "200", semester: 1 },
  { code: "EDU 202", title: "Child Development and Learning", units: 3, department: "edu", level: "200", semester: 2 },
  { code: "EDU 301", title: "Curriculum Studies", units: 3, department: "edu", level: "300", semester: 1 },
  { code: "EDU 302", title: "Measurement & Evaluation", units: 3, department: "edu", level: "300", semester: 2 },
  { code: "EDU 401", title: "Teaching Practice", units: 6, department: "edu", level: "400", semester: 1 },
  { code: "EDU 402", title: "Teaching Practice II", units: 3, department: "edu", level: "400", semester: 2 },
  { code: "EDU 499", title: "Research Project", units: 6, department: "edu", level: "400", semester: 2 },
  // --- Restored departments (19 Dec 2026), based on published outlines ---
  // Each department below follows one primary official source for its
  // codes/titles by level; where that source lists by level only, semester
  // placement is typical. Summaries and study notes are original content.
  // Agriculture: NUC CCMAS Agriculture 2023, B.Agriculture global structure.
  //   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Agriculture-2023.pdf
  // Banking & Finance: University of Ibadan Dept. of Banking & Finance
  //   Course Registration Guide (CCMAS-aligned; explicit semesters).
  //   https://ui.edu.ng/sites/default/files/DEPARTMENT%20OF%20BANKING%20%26%20FINANCE.pdf
  //   (UI reuses BAF 313 for two titles; Financial Management, 300 sem 2,
  //   is used here, matching NUC FIN 313 in Admin/Management CCMAS 2023.)
  // Botany: NUC CCMAS Sciences 2023, B.Sc. Botany, with 100-level semesters
  //   from the University of Ibadan Dept. of Botany NUC CCMAS document.
  //   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Sciences-CCMAS-2023-FINAL.pdf
  //   https://ui.edu.ng/sites/default/files/BOTANY%20UI%20%28NUC%20CCMAS%29.pdf
  // Medical Laboratory Science: NUC CCMAS Allied Health Sciences 2023,
  //   B.MLS global structure (100 level is general science; the official
  //   project MLS 504 sits at 500 level — MLS 499 is the house-style slot).
  //   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Allied-Health-Sciences-2023.pdf
  // Sociology: NUC CCMAS Social Sciences 2023, B.Sc. Sociology structure.
  //   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Social-Sciences-CCMAS-FINAL-2023-A.pdf
  // Statistics & Zoology: NUC CCMAS Sciences 2023 global structures;
  //   Zoology 100-level semesters follow UI Dept. of Zoology CCMAS pages,
  //   and NUC numbering ZOO 211/212 is used, not UI ZOO 201/202.
  //   https://www.nuc.edu.ng/wp-content/uploads/2026/03/Sciences-CCMAS-2023-FINAL.pdf
  //   https://sci.ui.edu.ng/courses-department-zoology

  // Agriculture
  { code: "AGG 102", title: "Introduction to Agriculture I", units: 2, department: "agr", level: "100", semester: 1 },
  { code: "AGG 112", title: "Introduction to Agriculture II", units: 1, department: "agr", level: "100", semester: 2 },
  { code: "AGR 201", title: "Principles of Agronomy", units: 3, department: "agr", level: "200", semester: 1 },
  { code: "AGR 204", title: "Introduction to Animal Production", units: 2, department: "agr", level: "200", semester: 1 },
  { code: "AGR 202", title: "Introduction to Agricultural Economics, Extension and Rural Sociology", units: 3, department: "agr", level: "200", semester: 2 },
  { code: "CPS 301", title: "Arable Crops Production", units: 2, department: "agr", level: "300", semester: 1 },
  { code: "ANS 304", title: "Non-Ruminant Animal Production", units: 2, department: "agr", level: "300", semester: 1 },
  { code: "AGE 307", title: "Introduction to Farm Management and Accounting", units: 2, department: "agr", level: "300", semester: 2 },
  { code: "CPS 401", title: "Crop Production Techniques I", units: 3, department: "agr", level: "400", semester: 1 },
  { code: "AGR 499", title: "SIWES Report", units: 2, department: "agr", level: "400", semester: 2 },

  // Banking & Finance
  { code: "BAF 101", title: "Introduction to Finance", units: 3, department: "baf", level: "100", semester: 1 },
  { code: "BAF 102", title: "Introduction to Finance II", units: 3, department: "baf", level: "100", semester: 2 },
  { code: "BAF 209", title: "Elements of Banking", units: 3, department: "baf", level: "200", semester: 1 },
  { code: "BAF 210", title: "Banking Methods and Process", units: 3, department: "baf", level: "200", semester: 2 },
  { code: "BAF 202", title: "Principles of Insurance", units: 2, department: "baf", level: "200", semester: 2 },
  { code: "BAF 303", title: "Principles of Finance", units: 3, department: "baf", level: "300", semester: 1 },
  { code: "BAF 305", title: "Financial Systems in Nigeria", units: 2, department: "baf", level: "300", semester: 1 },
  { code: "BAF 313", title: "Financial Management", units: 2, department: "baf", level: "300", semester: 2 },
  { code: "BAF 409", title: "Financial Technology (FINTEC)", units: 3, department: "baf", level: "400", semester: 1 },
  { code: "BAF 404", title: "Research Project", units: 6, department: "baf", level: "400", semester: 2 },

  // Botany
  { code: "BOT 102", title: "Introductory Botany", units: 2, department: "bot", level: "100", semester: 1 },
  { code: "BOT 141", title: "Basic Principles in Botany", units: 2, department: "bot", level: "100", semester: 2 },
  { code: "BOT 202", title: "Seedless Plants", units: 2, department: "bot", level: "200", semester: 1 },
  { code: "BOT 203", title: "Seed Plants", units: 2, department: "bot", level: "200", semester: 2 },
  { code: "BOT 301", title: "Plant Taxonomy", units: 3, department: "bot", level: "300", semester: 1 },
  { code: "BOT 304", title: "Plant Ecology", units: 3, department: "bot", level: "300", semester: 1 },
  { code: "BOT 303", title: "Plant Physiology", units: 3, department: "bot", level: "300", semester: 2 },
  { code: "BOT 305", title: "Mycology", units: 3, department: "bot", level: "300", semester: 2 },
  { code: "BOT 406", title: "Plant Pathology", units: 3, department: "bot", level: "400", semester: 1 },
  { code: "BOT 413", title: "Research Project", units: 6, department: "bot", level: "400", semester: 2 },

  // Medical Laboratory Science
  { code: "BIO 101", title: "General Biology I", units: 2, department: "mls", level: "100", semester: 1 },
  { code: "CHM 102", title: "General Chemistry II", units: 2, department: "mls", level: "100", semester: 2 },
  { code: "MLS 201", title: "Introduction to Medical Laboratory Science", units: 2, department: "mls", level: "200", semester: 1 },
  { code: "BCH 201", title: "General Biochemistry I", units: 2, department: "mls", level: "200", semester: 2 },
  { code: "MLS 301", title: "Basic Clinical Chemistry", units: 2, department: "mls", level: "300", semester: 1 },
  { code: "MLS 305", title: "Basic Immunology", units: 2, department: "mls", level: "300", semester: 1 },
  { code: "MLS 302", title: "Basic Haematology", units: 2, department: "mls", level: "300", semester: 2 },
  { code: "MLS 402", title: "Medical Laboratory Haematology", units: 2, department: "mls", level: "400", semester: 1 },
  { code: "MLS 410", title: "Clinical Chemistry I", units: 2, department: "mls", level: "400", semester: 2 },
  { code: "MLS 499", title: "Research Project", units: 6, department: "mls", level: "400", semester: 2 },

  // Sociology
  { code: "SOC 101", title: "Introduction to Sociology I", units: 2, department: "soc", level: "100", semester: 1 },
  { code: "SOC 106", title: "Introduction to Sociology II", units: 2, department: "soc", level: "100", semester: 2 },
  { code: "SOC 201", title: "History of Social Thought", units: 3, department: "soc", level: "200", semester: 1 },
  { code: "SOC 206", title: "Structure of the Nigerian Society", units: 2, department: "soc", level: "200", semester: 1 },
  { code: "SOC 202", title: "Social Change and Social Problems", units: 3, department: "soc", level: "200", semester: 2 },
  { code: "SOC 301", title: "Methods of Social Research & Statistics", units: 4, department: "soc", level: "300", semester: 1 },
  { code: "SOC 306", title: "Formal Organisations", units: 2, department: "soc", level: "300", semester: 1 },
  { code: "SOC 303", title: "Sociology of Crime and Delinquency", units: 4, department: "soc", level: "300", semester: 2 },
  { code: "SOC 401", title: "Classical and Contemporary Sociological Theories", units: 3, department: "soc", level: "400", semester: 1 },
  { code: "SOC 408", title: "Research Project", units: 6, department: "soc", level: "400", semester: 2 },

  // Statistics
  { code: "STA 111", title: "Descriptive Statistics", units: 3, department: "sta", level: "100", semester: 1 },
  { code: "STA 112", title: "Probability I", units: 3, department: "sta", level: "100", semester: 2 },
  { code: "STA 211", title: "Probability II", units: 3, department: "sta", level: "200", semester: 1 },
  { code: "STA 212", title: "Introduction to Social & Economic Statistics", units: 3, department: "sta", level: "200", semester: 1 },
  { code: "STA 221", title: "Statistical Inference II", units: 3, department: "sta", level: "200", semester: 2 },
  { code: "STA 311", title: "Probability III", units: 3, department: "sta", level: "300", semester: 1 },
  { code: "STA 321", title: "Statistical Inference III", units: 3, department: "sta", level: "300", semester: 1 },
  { code: "STA 312", title: "Distribution Theory I", units: 3, department: "sta", level: "300", semester: 2 },
  { code: "STA 412", title: "Distribution Theory II", units: 3, department: "sta", level: "400", semester: 1 },
  { code: "STA 499", title: "Research Project", units: 6, department: "sta", level: "400", semester: 2 },

  // Zoology
  { code: "ZOO 103", title: "Introductory Ecology", units: 2, department: "zoo", level: "100", semester: 1 },
  { code: "ZOO 101", title: "The Mammalian Body", units: 2, department: "zoo", level: "100", semester: 2 },
  { code: "ZOO 211", title: "Invertebrate Zoology I", units: 2, department: "zoo", level: "200", semester: 1 },
  { code: "ZOO 212", title: "Invertebrate Zoology II", units: 2, department: "zoo", level: "200", semester: 2 },
  { code: "ZOO 301", title: "Vertebrate Zoology", units: 2, department: "zoo", level: "300", semester: 1 },
  { code: "ZOO 312", title: "The Biology of Tropical Parasites", units: 2, department: "zoo", level: "300", semester: 1 },
  { code: "ZOO 311", title: "Comparative Animal Physiology", units: 2, department: "zoo", level: "300", semester: 2 },
  { code: "ZOO 411", title: "Entomology", units: 2, department: "zoo", level: "400", semester: 1 },
  { code: "ZOO 412", title: "Parasitology", units: 2, department: "zoo", level: "400", semester: 2 },
  { code: "ZOO 499", title: "Research Project", units: 6, department: "zoo", level: "400", semester: 2 },
];

export const COURSES: CatalogueCourse[] = [...DEPT_COURSES, ...GST];

/** Return courses for a department + level (department-specific + GST). */
export function coursesFor(
  departmentId: string,
  level: AcademicLevel,
): CatalogueCourse[] {
  return COURSES.filter(
    (c) =>
      c.level === level &&
      (c.department === departmentId || c.department === "*"),
  );
}
