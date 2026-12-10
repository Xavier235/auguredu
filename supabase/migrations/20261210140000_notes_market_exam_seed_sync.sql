-- Notes Market: complete seed sync for all 20 demo listings (University/JAMB/WAEC/NECO).
-- Run once in Supabase SQL Editor. Idempotent (on conflict do update), safe to re-run.
-- Adds missing exam_board rows so live /notes-market counts show JAMB/WAEC/NECO > 0.

insert into public.notes_market_listings (id, seller_name, title, course_code, subject, exam_board, description, content, price_naira, verified, verified_by, created_at)
values
  ('a0000000-0000-4000-8000-000000000001', 'Debola (demo)',
   'MTH 201 — Calculus cheat sheet', 'MTH 201', 'Mathematics', 'university',
   'Limits, differentiation and integration with worked examples from last semester''s exams.', $c$Calculus cheat sheet:
1. Limits: factorise, cancel, substitute.
2. Differentiation: product, quotient and chain rules.
3. Integration: reverse of the above; substitution and parts.
Practice: differentiate x^3 ln x; integrate 2x e^(x^2).$c$,
   0, true, 'Lecturer review', now() - interval '20 hours'),
  ('a0000000-0000-4000-8000-000000000002', 'Aisha (demo)',
   'PHY 102 — Mechanics summary', 'PHY 102', 'Physics', 'university',
   'Newton''s laws, work-energy and moments, with thirty past-question drills.', $c$Mechanics summary:
- F = ma, momentum p = mv, work W = Fd.
- Energy: KE = 1/2 mv^2, PE = mgh.
- 30 past-question drills with short answers included.$c$,
   800, false, null, now() - interval '19 hours'),
  ('a0000000-0000-4000-8000-000000000003', 'Tobi (demo)',
   'CSC 301 — Database design notes', 'CSC 301', 'Computer Science', 'university',
   'ER diagrams, normalisation to 3NF, and SQL joins — clean and exam-focused.', $c$Database design:
1. ER modelling: entities, attributes, relationships, keys.
2. Normal forms: 1NF → 2NF → 3NF examples.
3. SQL: SELECT, JOIN, GROUP BY, subqueries.
Derby tip: normalise before you model.$c$,
   2000, true, 'Lecturer review', now() - interval '18 hours'),
  ('a0000000-0000-4000-8000-000000000004', 'Fatima (demo)',
   'ENG 101 — Effective communication notes', 'ENG 101', 'English', 'university',
   'Essay structure, comprehension drills and exam-day tips for first-year English.', $c$Effective communication:
1. Essay plan: intro, 3 body points, conclusion.
2. Comprehension: skim, note questions, answer in own words.
3. Exam tips: allocate 10 mins reading, outline before writing.$c$,
   500, false, null, now() - interval '17 hours'),
  ('a0000000-0000-4000-8000-000000000005', 'Seyi (demo)',
   'JAMB Physics — Mechanics & Waves crash notes', 'JAMB/PHY', 'Physics', 'jamb',
   'Newton laws, moments and wave formulae with worked drills for JAMB.', $c$JAMB Physics crash notes:
1. F = ma, moment = F x distance; equilibrium needs resultant force and moment zero.
2. Work-energy: KE = 1/2 mv^2.
3. Waves: v = f x lambda; echo time = 2d / v.
Drill: 5 kg at 10 m/s — KE? Answer: 250 J.$c$,
   800, true, 'Lecturer review', now() - interval '16 hours'),
  ('a0000000-0000-4000-8000-000000000006', 'Ngozi (demo)',
   'WAEC Chemistry — Acids, Bases & Salts', 'WAEC/CHEM', 'Chemistry', 'waec',
   'pH, indicators and salt preparation in WAEC theory style.', $c$WAEC Chemistry notes:
1. pH < 7 acidic, > 7 alkaline; indicators show the pH range.
2. Soluble salts: precipitation method; insoluble salts: acid + metal, then filter.
3. Neutralisation: acid + base -> salt + water.
Tip: write equations with state symbols.$c$,
   700, true, 'Lecturer review', now() - interval '15 hours'),
  ('a0000000-0000-4000-8000-000000000007', 'Emeka (demo)',
   'NECO Biology — Cell & Transport summary', 'NECO/BIO', 'Biology', 'neco',
   'Cell organelles, diffusion and active transport for NECO objective.', $c$NECO Biology notes:
1. Organelles: nucleus (control), ribosome (protein), mitochondria (energy).
2. Diffusion: high to low concentration; needs no energy.
3. Active transport: low to high concentration; needs energy (ATP).
Drill: which needs energy? Answer: active transport.$c$,
   600, false, null, now() - interval '14 hours'),
  ('a0000000-0000-4000-8000-000000000008', 'Halima (demo)',
   'JAMB Use of English — Concord & Idioms pack', 'JAMB/ENG', 'Use of English', 'jamb',
   'Grammatical concord, prepositions and idioms with past-style drills.', $c$JAMB English pack:
1. Neither...nor / either...or: the verb agrees with the nearer subject.
2. Prepositions: agree TO, congratulate ON, depend ON.
3. Idioms: 'burn the candle at both ends' = work excessively hard.
Practice: Neither the principal nor the teachers ___ present. Answer: were.$c$,
   500, true, 'Lecturer review', now() - interval '13 hours'),
  ('a0000000-0000-4000-8000-000000000009', 'Ibrahim (demo)',
   'JAMB Biology — Cells & Nutrition drill notes', 'JAMB/BIO', 'Biology', 'jamb',
   'Cell structure, enzymes and plant/animal nutrition — mapped to the JAMB Biology syllabus topics.', $c$JAMB Biology drill notes:
1. Cell: nucleus controls the cell; chloroplast site of photosynthesis; mitochondria release energy.
2. Enzymes: lower activation energy; pH and temperature change their rate; denatured enzymes stop working.
3. Nutrition: photosynthesis needs light, water, CO2 and chlorophyll; animals need carbohydrates, proteins, fats, vitamins and minerals.
Try: a leaf kept in darkness has no starch — why? Light is needed for photosynthesis.$c$,
   600, true, 'Lecturer review', now() - interval '12 hours'),
  ('a0000000-0000-4000-8000-000000000010', 'Chidi (demo)',
   'WAEC Mathematics — Number, Algebra & Geometry', 'WAEC/MTH', 'Mathematics', 'waec',
   'Number bases, sequences, algebra and plane geometry — in WAEC syllabus order.', $c$WAEC Mathematics notes:
1. Number bases: convert to base 10 first, then work the operation — e.g. 1011_2 = 11_10.
2. Sequences: AP nth term = a + (n-1)d; GP multiplies by the common ratio each step.
3. Indices: a^m x a^n = a^(m+n); (a^m)^n = a^(mn).
4. Geometry: angles in a triangle add to 180 degrees; alternate angles on parallel lines are equal.
Try: 7th term of 3, 7, 11, ...? d = 4, a = 3, so 3 + 6x4 = 27.$c$,
   700, true, 'Lecturer review', now() - interval '11 hours'),
  ('a0000000-0000-4000-8000-000000000011', 'Amina (demo)',
   'NECO English Language — Comprehension & Summary tips', 'NECO/ENG', 'English Language', 'neco',
   'Comprehension reading, summary writing and oral forms for NECO candidates.', $c$NECO English notes:
1. Comprehension: read the questions first, skim the passage, then answer in your own words.
2. Summary: pick the main ideas of each paragraph, keep the title, write in your own words — do not copy sentences.
3. Oral forms: know words for stress, intonation, and sounds that change at word boundaries.
Try: your summary should be about one-third the length of the original.$c$,
   500, false, null, now() - interval '10 hours'),
  ('a0000000-0000-4000-8000-000000000012', 'Bello (demo)',
   'NECO Chemistry — Separation, Acids & Metals', 'NECO/CHEM', 'Chemistry', 'neco',
   'Separation techniques, acid-base reactions and reactivity — NECO objective style.', $c$NECO Chemistry notes:
1. Separation: filtration for insoluble solids, evaporation to get salt from solution, distillation for liquids with different boiling points.
2. Acids and bases: acid + metal -> salt + hydrogen; acid + base -> salt + water.
3. Reactivity: potassium and sodium react fast with water; copper barely reacts — that is why copper is used for wires.
Try: how do you get salt from seawater? Evaporate or distil — both use the boiling point difference.$c$,
   600, true, 'Lecturer review', now() - interval '9 hours'),
  ('a0000000-0000-4000-8000-000000000013', 'Funmi (demo)',
   'WAEC English Language — Comprehension & Summary made simple', 'WAEC/ENG', 'English Language', 'waec',
   'How to read comprehension passages, summarise in your own words, and avoid losing marks in the oral forms section.', $c$WAEC English pack:
1. Comprehension: read the questions BEFORE the passage, underline keywords, then skim once and answer in short complete sentences.
2. Summary: find the main idea of each paragraph (usually the first or last sentence), drop examples and details, and write in your own words.
3. Oral forms: know word/letter sounds, stress patterns, and silent letters — e.g. 'knight' (k is silent), 'write' (w silent).
Try: keep your summary to about one-third of the original passage length.$c$,
   600, true, 'Lecturer review', now() - interval '8 hours'),
  ('a0000000-0000-4000-8000-000000000014', 'Kola (demo)',
   'JAMB Mathematics — Algebra & Number Bases drills', 'JAMB/MTH', 'Mathematics', 'jamb',
   'Indices, logarithms, sequences and base conversions with step-by-step worked examples.', $c$JAMB Mathematics pack:
1. Number bases: convert everything to base 10 first, then do the operation. 1101_2 = 13_10.
2. Indices: x^a x^b = x^(a+b); (x^a)^b = x^(ab); x^-n = 1/x^n.
3. Logs: log(ab) = log a + log b; log a^m = m log a.
4. AP: nth term = a + (n-1)d. GP: nth term = ar^(n-1).
Try: 5th term of 2, 6, 10, ...? d = 4, so 2 + 4x4 = 18.$c$,
   750, true, 'Lecturer review', now() - interval '7 hours'),
  ('a0000000-0000-4000-8000-000000000015', 'Yusuf (demo)',
   'NECO Physics — Motion, Force & Pressure notes', 'NECO/PHY', 'Physics', 'neco',
   'Speed, velocity, acceleration, F = ma, density and pressure — the core NECO objective topics in plain language.', $c$NECO Physics pack:
1. Motion: speed = distance/time; velocity = displacement/time; acceleration = change in velocity/time.
2. Newton's second law: F = ma — double the force, double the acceleration for the same mass.
3. Density: mass/volume. Water is 1000 kg/m3.
4. Pressure: force/area — a sharp needle has tiny area, so pressure is huge.
Try: a car travels 100 m in 5 s — speed? 20 m/s.$c$,
   650, false, null, now() - interval '6 hours'),
  ('a0000000-0000-4000-8000-000000000016', 'Hauwa (demo)',
   'WAEC Geography — Maps, Weather & Climate', 'WAEC/GEO', 'Geography', 'waec',
   'Map reading, weather elements and climate regions — WAEC theory and objective in one pack.', $c$WAEC Geography pack:
1. Maps: use scale (1 cm = X km), compass bearings, and grid references (eastings before northings).
2. Weather elements: temperature, rainfall, humidity, wind, pressure — and instruments that measure each.
3. Climate: equatorial (hot, wet all year), savanna (wet/dry seasons), desert (very low rain).
4. Rocks: igneous (volcanic, hard), sedimentary (layered, e.g. limestone), metamorphic (changed by heat/pressure).
Try: which climate has two rainy peaks? Savanna — bimodal rainfall.$c$,
   700, true, 'Lecturer review', now() - interval '5 hours'),
  ('a0000000-0000-4000-8000-000000000017', 'Bola (demo)',
   'JAMB Literature in English — Prose, Poetry & Drama guide', 'JAMB/LIT', 'Literature in English', 'jamb',
   'Themes, characters and literary devices for the JAMB Literature syllabus — plus how to answer unseen passages.', $c$JAMB Literature pack:
1. Prose: novels — themes (colonialism, betrayal, ambition), characters (hero, foil, protagonist), and narration (first/third person).
2. Poetry: devices — metaphor, simile, personification, alliteration; tone and mood; imagery.
3. Drama: playwright, acts/scenes, chorus, soliloquy (speaking alone), aside (speaking to the audience).
4. Unseen passages: read the title and questions first, note themes, then answer in your own words.
Try: 'He is a lion in the assembly' — what device? Metaphor.$c$,
   550, false, null, now() - interval '4 hours'),
  ('a0000000-0000-4000-8000-000000000018', 'Tunde (demo)',
   'NECO Economics — Demand, Supply & Market Structures', 'NECO/ECO', 'Economics', 'neco',
   'Law of demand and supply, elasticity, and market types — written in simple exam-ready language.', $c$NECO Economics pack:
1. Demand: the more the price, the less people buy (inverse relationship). Shifters: income, tastes, price of substitutes.
2. Supply: the more the price, the more producers sell. Shifters: cost of inputs, technology, number of sellers.
3. Equilibrium: demand = supply at the market price.
4. Markets: perfect competition (many sellers, same product), monopoly (one seller), oligopoly (a few big sellers).
Try: if the price of garri rises, what happens to demand for yam? It rises — substitutes.$c$,
   700, true, 'Lecturer review', now() - interval '3 hours'),
  ('a0000000-0000-4000-8000-000000000019', 'Efe (demo)',
   'WAEC Agricultural Science — Crops, Soils & Livestock', 'WAEC/AGR', 'Agricultural Science', 'waec',
   'Soil types, crop production and livestock management — the WAEC agriculture syllabus in short notes.', $c$WAEC Agriculture pack:
1. Soils: loam (best for crops), clay (hard, holds water), sand (loose, drains fast). Improve soil with manure and compost.
2. Crop production: land preparation, seed selection, spacing, weeding, pest control, harvesting.
3. Livestock: cattle (beef/dairy), poultry (broilers/layers), goats/sheep — feed, housing and disease prevention.
4. Composting turns crop remains into manure and improves soil fertility.
Try: why is loam ideal? It balances air, water and nutrients.$c$,
   600, true, 'Lecturer review', now() - interval '2 hours'),
  ('a0000000-0000-4000-8000-000000000020', 'Segun (demo)',
   'JAMB Chemistry — Atomic Structure & Mole Concept', 'JAMB/CHEM', 'Chemistry', 'jamb',
   'Subatomic particles, electron arrangement, and mole calculations with easy worked examples.', $c$JAMB Chemistry pack:
1. Atom: protons + neutrons = nucleus; electrons orbit. Atomic number = protons; mass number = protons + neutrons.
2. Electron arrangement (1-8 rule for first levels): 2, 8, 8... e.g. sodium (11) = 2,8,1.
3. Moles: moles = mass / molar mass; moles = volume / 24 dm3 at RTP (room temperature and pressure).
4. Avogadro constant: 1 mole = 6.02 x 10^23 particles.
Try: 4 g of hydrogen (H2, Mr = 2) — moles? 4/2 = 2 moles.$c$,
   750, true, 'Lecturer review', now() - interval '1 hours')
on conflict (id) do update set
  seller_name = excluded.seller_name,
  title = excluded.title,
  course_code = excluded.course_code,
  subject = excluded.subject,
  exam_board = excluded.exam_board,
  description = excluded.description,
  content = excluded.content,
  price_naira = excluded.price_naira,
  verified = excluded.verified,
  verified_by = excluded.verified_by;
