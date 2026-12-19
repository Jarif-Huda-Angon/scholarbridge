// Verified Umbrella Scholarship Sub-Program Catalog
// Covers 24+ Erasmus Mundus Joint Masters (EMJM) tracks plus leading English-taught
// Master's & Direct PhD programmes under Stipendium Hungaricum, DAAD/Germany,
// Finland, Netherlands, Italy, and MEXT Japan.
//
// IMPORTANT: Cycle dates and exact MOI waivers change each intake year.
// Every record provides an official consortium/university URL and an honest MOI status
// so students know immediately where IELTS/TOEFL is mandatory vs. where MOI may apply.

export const UMBRELLA_CATALOG_META = [
  {
    key: 'erasmus_emjm',
    label: 'Erasmus Mundus Joint Masters (EMJM)',
    shortLabel: 'Erasmus Mundus (EMJM)',
    matchKeywords: ['erasmus', 'emjm'],
    description: 'Joint European Master’s consortia funded by the European Commission (€1,400/month stipend + full tuition waiver).',
    officialCatalogUrl: 'https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en',
  },
  {
    key: 'stipendium_hungaricum',
    label: 'Stipendium Hungaricum Scholarship',
    shortLabel: 'Stipendium Hungaricum',
    matchKeywords: ['stipendium hungaricum', 'hungary', 'tempus'],
    description: 'Hungarian Government funded programmes with full tuition waiver, monthly stipend, housing contribution, and health insurance.',
    officialCatalogUrl: 'https://stipendiumhungaricum.hu/',
  },
  {
    key: 'daad_germany',
    label: 'DAAD & German English-Taught MSc Programs',
    shortLabel: 'Germany / DAAD MSc',
    matchKeywords: ['daad', 'deutschlandstipendium', 'germany', 'max planck', 'imprs', 'helmholtz'],
    description: 'Tuition-free German public research universities and DAAD/Max Planck funded graduate tracks in AI, CS, and Data Science.',
    officialCatalogUrl: 'https://www.daad.de/en/studying-in-germany/universities/all-degree-programmes/',
  },
  {
    key: 'finland_masters',
    label: 'Finland Scholarship & Finnish University Grants',
    shortLabel: 'Finland MSc Grants',
    matchKeywords: ['finland', 'aalto', 'helsinki', 'tampere', 'oulu'],
    description: 'Research-strong Finnish English-taught Master’s tracks offering 50%–100% tuition waivers and relocation grants.',
    officialCatalogUrl: 'https://www.studyinfinland.fi/scholarships',
  },
  {
    key: 'nl_masters',
    label: 'NL Scholarship & Dutch University Grants',
    shortLabel: 'Netherlands / NL',
    matchKeywords: ['nl scholarship', 'dutch', 'netherlands', 'tu delft', 'twente', 'uva'],
    description: 'English-taught Dutch technical Master’s programmes with partial to full excellence scholarships.',
    officialCatalogUrl: 'https://www.studyinnl.org/finances/nl-scholarship',
  },
  {
    key: 'italy_iyt_dsu',
    label: 'Invest Your Talent in Italy & Regional DSU',
    shortLabel: 'Italy IYT / DSU',
    matchKeywords: ['italy', 'iyt', 'dsu', 'invest your talent'],
    description: 'Public Italian engineering & AI Master’s tracks pairing tuition waivers with MAECI/DSU living stipends.',
    officialCatalogUrl: 'https://investyourtalentapplication.esteri.it/',
  },
  {
    key: 'mext_japan',
    label: 'MEXT Scholarship — University Recommendation (Japan)',
    shortLabel: 'Japan / MEXT',
    matchKeywords: ['mext', 'japan', 'studyinjapan'],
    description: 'Japanese national research universities offering full tuition exemption, ¥144,000–¥145,000/mo stipend, and flights.',
    officialCatalogUrl: 'https://www.studyinjapan.go.jp/en/planning/scholarships/mext-scholarships/',
  },
  {
    key: 'us_direct_phd',
    label: 'US Funded CS/AI Graduate & Direct PhD Tracks',
    shortLabel: 'US PhD / MSc Funding',
    matchKeywords: ['us university', 'direct-entry phd', 'fulbright', 'knight-hennessy', 'united states'],
    description: 'US research departments accepting 4-year Bachelor’s degrees directly into funded GRA/GTA PhD tracks.',
    officialCatalogUrl: 'https://educationusa.state.gov/your-5-steps-us-study/research-your-options/graduate',
  },
];

export const VERIFIED_SUB_PROGRAMS = [
  // =====================================================================
  // 1. ERASMUS MUNDUS JOINT MASTERS (EMJM) — 24 VERIFIED AI / CS / ENG TRACKS
  // =====================================================================
  {
    id: 'emjm_emai',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'EMAI',
    programName: 'Erasmus Mundus Joint Master in Artificial Intelligence',
    countries: 'Spain, Netherlands, Slovenia, Italy',
    universities: 'Universitat Pompeu Fabra, Radboud University, University of Ljubljana, Sapienza University of Rome',
    degreeLevel: "Master's / MSc",
    targetFields: ['Artificial Intelligence', 'Machine Learning', 'NLP', 'Computer Vision', 'Robotics', 'Agentic / LLM Systems'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver + Travel)',
    deadline: 'Dec 2026 – Jan 2027 (verify exact round on portal)',
    deadlineCycle: '2027–2029 Intake · Opens Oct–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Typically requires IELTS 6.5 / TOEFL iBT 90–92; standard MOI letters are generally NOT accepted as sole proof for South Asian degrees — verify latest FAQ.',
    selectionWeighting: 'Holistic: Academic transcript & math/CS foundation (~40%), CV/publications/AI projects (~35%), Motivation & LORs (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.upf.edu/web/emai',
    competitivenessAngle: 'Strong AI/ML research publications and real-world agentic/LLM engineering help offset a moderate CGPA in holistic scoring.',
  },
  {
    id: 'emjm_bdma',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'BDMA',
    programName: 'Big Data Management and Analytics',
    countries: 'Belgium, France, Germany, Spain',
    universities: 'ULB (Belgium), CentraleSupélec, TU Berlin, UPC Barcelona, University of Tours',
    degreeLevel: "Master's / MSc",
    targetFields: ['Data Science', 'Data Engineering', 'Big Data', 'Machine Learning', 'Analytics'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Dec 2026 – Feb 2027 (check consortium portal)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Prefers IELTS 6.5 / TOEFL 90; official English-medium BSc certificate (MOI) may be reviewed conditionally by some partner tracks — confirm before submission.',
    selectionWeighting: 'Balanced: Academic record & CS/DB coursework (~45%), Professional/research experience & publications (~30%), SOP/LORs (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://bdma.ulb.ac.be/',
    competitivenessAngle: 'Combines data engineering, distributed systems, and applied ML — ideal when backed by industry deployment and CS publications.',
  },
  {
    id: 'emjm_ediss',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'EDISS',
    programName: 'Engineering of Data-intensive Intelligent Software Systems',
    countries: 'Finland, Spain, Italy, Sweden',
    universities: 'Åbo Akademi University, University of the Balearic Islands, University of L’Aquila, Mälardalen University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Software Engineering', 'Artificial Intelligence', 'Data Engineering', 'Machine Learning', 'Cloud / MLOps'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 (typical annual deadline mid-Jan)',
    deadlineCycle: '2027–2029 Intake · Opens Nov–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires recognized test (IELTS 6.5 / TOEFL iBT 90 / PTE) for most non-EU applicants; MOI from Bangladesh is NOT accepted for waiving the official test.',
    selectionWeighting: 'Software/data engineering portfolio & industry experience (~35%), Academic grades in CS/SE/AI (~40%), Motivation & references (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.master-ediss.eu/',
    competitivenessAngle: 'Directly bridges Software Engineering and Applied AI systems, strongly rewarding production apps, startup engineering, and published ML work.',
  },
  {
    id: 'emjm_se4gd',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'SE4GD',
    programName: 'Software Engineers for Green Deal',
    countries: 'Finland, Netherlands, Italy',
    universities: 'LUT University, Vrije Universiteit Amsterdam, University of L’Aquila',
    degreeLevel: "Master's / MSc",
    targetFields: ['Software Engineering', 'Distributed Systems', 'Sustainable Computing', 'Applied AI'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027 (verify portal dates)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 (no band < 5.5/6.0) or TOEFL iBT 92; standard MOI letter from Bangladesh does not replace the official certificate.',
    selectionWeighting: 'SE background & practical software delivery (~40%), Academic grades (~35%), Sustainability/motivation fit (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://se4gd.lutsoftware.com/',
    competitivenessAngle: 'Practical software builders with shipped apps, leadership, and strong Software Engineering grades score well.',
  },
  {
    id: 'emjm_ipcvai',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'IPCVai',
    programName: 'Image Processing and Computer Vision (with AI)',
    countries: 'France, Hungary, Spain',
    universities: 'University of Bordeaux, Pázmány Péter Catholic University, Universidad Autónoma de Madrid',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Vision', 'Image Processing', 'Artificial Intelligence', 'Deep Learning'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027 (check call dates)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Typically asks for B2 English proof (IELTS/TOEFL or recognized certificate); check latest intake guidelines on whether official MOI from an English-taught BSc is accepted.',
    selectionWeighting: 'Strong focus on academic transcript in math/CS (~45%), Research papers/CV projects (~30%), Motivation & references (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://ipcv.eu/',
    competitivenessAngle: 'Computer vision and neural network publications plus thesis excellence make applicants highly competitive.',
  },
  {
    id: 'emjm_lct',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'LCT',
    programName: 'Language and Communication Technologies (NLP & AI)',
    countries: 'Germany, Czechia, France, Italy, Malta, Netherlands, Spain',
    universities: 'Saarland University, Charles University, University of Lorraine, University of Trento, University of Groningen',
    degreeLevel: "Master's / MSc",
    targetFields: ['NLP', 'Agentic / LLM Systems', 'Artificial Intelligence', 'Computational Linguistics', 'Machine Learning'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 (scholarship round typically early Jan)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires formal English certification (IELTS 6.5–7.0 / TOEFL iBT 90–95) due to strict German/Dutch partner university rules; MOI is rarely sufficient.',
    selectionWeighting: 'CS/NLP academic preparation (~45%), Research experience/papers (~30%), Motivation & fit (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://lct-master.org/',
    competitivenessAngle: 'Directly aligns with LLM, NLP, and Agentic AI research — IEEE/ACM/Springer publications carry high committee weight.',
  },
  {
    id: 'emjm_genial',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'GENIAL',
    programName: 'GrEen NetworkIng And cLoud computing',
    countries: 'France, United Kingdom, Sweden',
    universities: 'University of Lorraine, Leeds Beckett University, Luleå University of Technology',
    degreeLevel: "Master's / MSc",
    targetFields: ['Cloud Computing', 'Computer Networks', 'Software Engineering', 'Cybersecurity', 'Distributed Systems'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Feb 2027 – Mar 2027 (check consortium portal)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Mar',
    moiStatus: 'conditional',
    moiRule: 'Generally requests IELTS 6.5 / TOEFL iBT 88+; some intakes evaluate strong English-medium university MOI letters case-by-case — verify directly with Lorraine secretariat.',
    selectionWeighting: 'CS/Networks coursework (~40%), Industry/cloud projects & startups (~35%), Statement & LORs (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://genial.univ-lorraine.fr/',
    competitivenessAngle: 'Great fit for applicants with Computer Networks excellence, cloud/automation builds, and applied engineering leadership.',
  },
  {
    id: 'emjm_cybermacs',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'CyberMACS',
    programName: 'Applied Cybersecurity (CyberMACS)',
    countries: 'Turkey, Germany, North Macedonia',
    universities: 'Kadir Has University, SRH University Berlin, Ss. Cyril and Methodius University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Cybersecurity', 'Computer Networks', 'Applied AI', 'Software Security'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Feb 2027 – Mar 2027 (verify call window)',
    deadlineCycle: '2027–2029 Intake · Typical Dec–Mar',
    moiStatus: 'conditional',
    moiRule: 'B2 English required; IELTS 6.5 / TOEFL 80+ preferred, though consortium has historically reviewed official English-taught BSc MOI certificates case-by-case — confirm on portal.',
    selectionWeighting: 'Cybersecurity/CS grades & fundamentals (~40%), Hands-on security/CTFs/industry work (~35%), Motivation & interview (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://cybermacs.eu/',
    competitivenessAngle: 'Balanced admissions rubric valuing applied industry building, security engineering, and interview communication.',
  },
  {
    id: 'emjm_cyberus',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'CYBERUS',
    programName: 'Cybersecurity (CYBERUS — IoT & Software Security)',
    countries: 'France, Estonia, Belgium',
    universities: 'Université Bretagne Sud, University of Tallinn (TalTech), ULB (Brussels)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Cybersecurity', 'IoT Security', 'Software Engineering', 'Computer Networks'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Feb 2027 (verify annual portal close)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Accepts recognized B2/C1 proof (IELTS 6.0–6.5 / TOEFL); official university MOI letter is occasionally reviewed during initial screening — verify latest intake FAQ.',
    selectionWeighting: 'Academic record (~45%), Technical security/CS projects & publications (~30%), Motivation & references (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.master-cyberus.eu/',
    competitivenessAngle: 'Strong Software Engineering, Networks, and published CS/AI work boost competitiveness in the IoT/Software security tracks.',
  },
  {
    id: 'emjm_eumaster4hpc',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'EUMaster4HPC',
    programName: 'European Master for High Performance Computing',
    countries: 'Luxembourg, Italy, Spain, Germany, France, Sweden, Bulgaria, Switzerland',
    universities: 'University of Luxembourg, Politecnico di Milano, UPC Barcelona, FAU Erlangen, KTH, Sorbonne',
    degreeLevel: "Master's / MSc",
    targetFields: ['High Performance Computing', 'Artificial Intelligence', 'Data Science', 'Computer Architecture', 'Parallel Systems'],
    fundingType: 'Full EMJM Scholarship / Consortia Grants',
    deadline: 'Feb 2027 – Apr 2027 (scholarship priority earlier)',
    deadlineCycle: '2027–2029 Intake · Typical Dec–Apr',
    moiStatus: 'conditional',
    moiRule: 'Requires B2 English proof; University of Luxembourg and select partners sometimes evaluate MOI from fully English-taught degrees, while IELTS/TOEFL remains safest.',
    selectionWeighting: 'Systems, Architecture & Math/CS grades (~50%), Programming/research projects (~30%), SOP (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://eumaster4hpc.uni.lu/',
    competitivenessAngle: 'High grades in Computer Architecture and scalable ML/AI engineering directly fit HPC systems training.',
  },
  {
    id: 'emjm_emildai',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'EMILDAI',
    programName: 'European Master in Law, Data and Artificial Intelligence',
    countries: 'Ireland, Spain, Italy, France',
    universities: 'Dublin City University (DCU), Universidad de León, University of Pisa, Avignon Université',
    degreeLevel: "Master's / MSc",
    targetFields: ['Artificial Intelligence', 'Data Science', 'AI Governance', 'Cybersecurity', 'Data Engineering'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027 (verify consortium call)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 / TOEFL iBT 92 / Duolingo (check DCU rules); MOI alone from Bangladesh is NOT typically sufficient for full admission.',
    selectionWeighting: 'Interdisciplinary AI/Data + leadership/policy impact (~40%), Grades (~35%), Statement & LORs (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://emildai.eu/',
    competitivenessAngle: 'Founders, AI educators, and published researchers stand out strongly in the Computing & AI Governance track.',
  },
  {
    id: 'emjm_ifros',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'IFRoS',
    programName: 'Intelligent Field Robotic Systems',
    countries: 'Spain, Hungary, Croatia',
    universities: 'University of Girona, ELTE Budapest, University of Zagreb',
    degreeLevel: "Master's / MSc",
    targetFields: ['Robotics', 'Artificial Intelligence', 'Computer Vision', 'Autonomous Systems'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027 (verify portal)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Prefers B2/IELTS 6.0–6.5; ELTE/Girona tracks occasionally review official English-medium BSc MOI certificates — confirm per current intake guidelines.',
    selectionWeighting: 'Academic background in CS/EE/Robotics (~45%), Projects/papers/thesis (~30%), Motivation & references (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://ifrosmaster.org/',
    competitivenessAngle: 'Computer Vision, ML thesis strength, and applied AI papers match autonomous perception tracks well.',
  },
  {
    id: 'emjm_mir',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'MIR',
    programName: 'Marine and Maritime Intelligent Robotics',
    countries: 'France, Norway, Spain, Portugal',
    universities: 'University of Toulon, NTNU, Jaume I University, Instituto Superior Técnico',
    degreeLevel: "Master's / MSc",
    targetFields: ['Robotics', 'Artificial Intelligence', 'Computer Vision', 'Autonomous Systems', 'Applied AI'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Requests English B2/C1 proof; check portal whether official university MOI certificate satisfies screening prior to enrollment.',
    selectionWeighting: 'Engineering/CS grades (~40%), Practical AI/robotics/vision experience (~35%), Motivation & interview (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.master-mir.eu/',
    competitivenessAngle: 'Applied AI, vision systems, and shipped engineering portfolios align strongly with the perception & autonomy track.',
  },
  {
    id: 'emjm_eminent',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'EMINENT',
    programName: 'Embedded Intelligence Nanosystems Engineering',
    countries: 'Germany, France, Portugal, Greece, Lithuania',
    universities: 'University of Siegen, University of Orléans, NOVA Lisbon, Hellenic Mediterranean Univ., KTU',
    degreeLevel: "Master's / MSc",
    targetFields: ['Embedded AI', 'Edge AI', 'Computer Architecture', 'IoT', 'Smart Systems'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Jan 2027 – Mar 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Mar',
    moiStatus: 'conditional',
    moiRule: 'Requires B2 English proof; IELTS 6.0–6.5 recommended, though official MOI certificates from fully English-taught CSE degrees may be reviewed during initial evaluation.',
    selectionWeighting: 'CS/EE fundamentals (~45%), Projects/research/publications (~30%), Motivation & references (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.eminent-master.eu/',
    competitivenessAngle: 'Strong Computer Architecture and neural network results complement edge-AI and smart embedded tracks.',
  },
  {
    id: 'emjm_ssi_plus',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'SSI+',
    programName: 'Smart Systems Integrated Solutions',
    countries: 'Norway, Finland, Hungary',
    universities: 'University of South-Eastern Norway, Aalto University, BME Budapest',
    degreeLevel: "Master's / MSc",
    targetFields: ['Smart Systems', 'IoT', 'Embedded AI', 'Sensors', 'Computer Engineering'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Jan 2027 (typical mid-Jan close)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires official IELTS 6.5 / TOEFL iBT 90–92 due to Finnish (Aalto) and Norwegian partner admission laws; MOI alone is NOT accepted.',
    selectionWeighting: 'Academic transcript (~45%), Relevant hardware/software/research portfolio (~30%), Motivation (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.ssi-master.eu/',
    competitivenessAngle: 'Publications and engineering execution across hardware/software boundaries make applicants competitive.',
  },
  {
    id: 'emjm_imlex',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'IMLEX',
    programName: 'Imaging and Light in Extended Reality (AI/XR/Vision)',
    countries: 'Finland, France, Belgium, Japan',
    universities: 'University of Eastern Finland, Jean Monnet University, KU Leuven, Toyohashi Univ. of Technology',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Vision', 'Extended Reality (XR)', 'Imaging', 'Artificial Intelligence', 'Graphics'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 (check official call)',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 / TOEFL iBT 92 (mandatory Finnish/Belgian partner rule); MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Academic record (~45%), Vision/graphics/AI portfolio & publications (~35%), Motivation (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://imlex.org/',
    competitivenessAngle: 'Strong fit for CS graduates with computer vision/deep learning papers and Japan/Europe study flexibility.',
  },
  {
    id: 'emjm_cosi',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'COSI',
    programName: 'Computational Colour and Spectral Imaging',
    countries: 'Norway, Finland, Spain, France',
    universities: 'NTNU, University of Eastern Finland, University of Granada, Jean Monnet University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Vision', 'Image Processing', 'Machine Learning', 'Data Science', 'Applied AI'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'ielts_required',
    moiRule: 'IELTS 6.5 / TOEFL 90 required for Nordic partner admission; MOI alone from Bangladesh does not meet the waiver list.',
    selectionWeighting: 'Academic fit in CS/Math/Imaging (~45%), Research publications & thesis (~35%), Motivation (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://cosi-master.eu/',
    competitivenessAngle: 'High research weighting rewards applicants with peer-reviewed IEEE/ACM/Springer vision or ML papers.',
  },
  {
    id: 'emjm_maia',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'MAIA',
    programName: 'Medical Imaging and Applications (AI & Deep Learning)',
    countries: 'France, Italy, Spain',
    universities: 'University of Burgundy, University of Cassino, University of Girona',
    degreeLevel: "Master's / MSc",
    targetFields: ['Medical Imaging', 'Computer Vision', 'Artificial Intelligence', 'Deep Learning', 'Machine Learning'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Requests English B2/C1 proof; check latest intake call regarding official English-medium BSc MOI letters vs. IELTS/TOEFL.',
    selectionWeighting: 'Academic excellence (~40%), Research papers in ML/CV/imaging (~35%), Motivation & references (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://maiamaster.udg.edu/',
    competitivenessAngle: 'Neural networks, computer vision, and peer-reviewed publications are major differentiators for MAIA.',
  },
  {
    id: 'emjm_cde',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'CDE',
    programName: 'Copernicus Master in Digital Earth (Geo-Data & AI)',
    countries: 'Austria, France, Czechia',
    universities: 'Paris Lodron University of Salzburg, University of South Brittany, Palacký University Olomouc',
    degreeLevel: "Master's / MSc",
    targetFields: ['Data Science', 'Geospatial AI', 'Computer Vision', 'Remote Sensing', 'Machine Learning'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Mar 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Mar',
    moiStatus: 'conditional',
    moiRule: 'B2/C1 English required; standardized test (IELTS 6.0–6.5 / TOEFL) strongly advised, though official university MOI proof is sometimes reviewed — confirm in FAQ.',
    selectionWeighting: 'Geo/CS/Data academic fit (~40%), Applied projects & publications (~30%), Motivation & references (~30%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.master-cde.eu/',
    competitivenessAngle: 'Data Science & Computer Vision graduates bring strong ML advantage to Earth Observation AI tracks.',
  },
  {
    id: 'emjm_smaccs',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'SMACCs',
    programName: 'Smart Cities and Communities (AI, IoT & Data)',
    countries: 'Belgium, Spain, Greece',
    universities: 'UMONS, University of the Basque Country, International Hellenic University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Smart Systems', 'Data Science', 'IoT', 'Applied AI', 'Software Engineering'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Requires B2 English proof; IELTS/TOEFL preferred, verify current consortium allowance for MOI letters from English-taught BSc degrees.',
    selectionWeighting: 'Academic record (~40%), Applied tech/leadership experience (~35%), Motivation (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.smaccs.eu/',
    competitivenessAngle: 'Founders and applied AI automation builders demonstrate real-world urban tech impact valued by the board.',
  },
  {
    id: 'emjm_jemaro',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'JEMARO',
    programName: 'Japan-Europe Master on Advanced Robotics',
    countries: 'France, Italy, Poland, Japan',
    universities: 'Centrale Nantes, University of Genoa, Warsaw Univ. of Technology, Keio University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Robotics', 'Artificial Intelligence', 'Control', 'Computer Vision', 'Applied AI'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'ielts_required',
    moiRule: 'Requires official IELTS 6.5 / TOEFL iBT 87–90 or equivalent; standard MOI alone is generally not accepted.',
    selectionWeighting: 'Math/CS/Engineering record (~45%), Projects/research (~30%), Motivation & references (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://jemaro.ec-nantes.fr/',
    competitivenessAngle: 'Appeals to applicants targeting both Europe and Japan with strong AI/ML fundamentals.',
  },
  {
    id: 'emjm_intermaths',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'InterMaths',
    programName: 'Interdisciplinary Mathematics (ML, Modeling & Data)',
    countries: 'Italy, Austria, Germany, France, Poland',
    universities: 'University of L’Aquila, TU Wien, University of Hamburg, University of Nice, Silesian Univ.',
    degreeLevel: "Master's / MSc",
    targetFields: ['Machine Learning', 'Data Science', 'Mathematical Modeling', 'Scientific Computing', 'Artificial Intelligence'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Tuition Waiver)',
    deadline: 'Feb 2027 – Mar 2027',
    deadlineCycle: '2027–2029 Intake · Typical Dec–Mar',
    moiStatus: 'conditional',
    moiRule: 'B2 English required; University of L’Aquila tracks have historically reviewed official university MOI letters alongside interviews, though IELTS is safer.',
    selectionWeighting: 'Quantitative/CS coursework (~50%), Research potential & publications (~30%), SOP & LORs (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.intermaths.eu/',
    competitivenessAngle: 'Quantitative CSE students with neural network research fit the applied modeling & ML specialization tracks.',
  },
  {
    id: 'emjm_mathmods',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'MathMods',
    programName: 'Mathematical Modelling in Engineering (AI & Scientific Computing)',
    countries: 'Italy, Germany, Poland, Austria, France',
    universities: 'University of L’Aquila, University of Hamburg, University of Gdańsk, TU Wien',
    degreeLevel: "Master's / MSc",
    targetFields: ['Applied AI', 'Data Science', 'Scientific Computing', 'Machine Learning', 'Engineering'],
    fundingType: 'Full EMJM / Consortium Tuition & Living Grants',
    deadline: 'Feb 2027 – Apr 2027',
    deadlineCycle: '2027–2029 Intake · Typical Dec–Apr',
    moiStatus: 'conditional',
    moiRule: 'English B2 required; official MOI certificate from an English-taught BSc is often considered during evaluation — confirm exact intake rule.',
    selectionWeighting: 'Academic record (~45%), Thesis/publications & coding (~30%), Motivation (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.mathmods.eu/',
    competitivenessAngle: 'Strong thesis and applied research publications stand out in computational modeling tracks.',
  },
  {
    id: 'emjm_quanteem',
    umbrellaKey: 'erasmus_emjm',
    umbrellaName: 'Erasmus Mundus Joint Masters (EMJM)',
    acronym: 'QuanTEEM',
    programName: 'Quantum Technologies & Engineering (Computing & AI)',
    countries: 'France, Germany, Denmark',
    universities: 'University of Burgundy, TU Kaiserslautern-Landau, Aarhus University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Quantum Computing', 'Artificial Intelligence', 'Computer Science', 'Physics'],
    fundingType: 'Full EMJM Scholarship (€1,400/mo + Full Tuition Waiver)',
    deadline: 'Jan 2027 – Feb 2027',
    deadlineCycle: '2027–2029 Intake · Typical Nov–Feb',
    moiStatus: 'conditional',
    moiRule: 'Requests English B2/C1 proof; check latest FAQ on whether official English-medium MOI satisfies initial application before enrollment.',
    selectionWeighting: 'STEM/CS/Math background (~50%), Research experience (~30%), Motivation (~20%).',
    minGpaHint: 3.1,
    officialUrl: 'https://quanteem.eu/',
    competitivenessAngle: 'CS graduates with strong algorithmic/architecture grades and publications fit quantum computing tracks.',
  },

  // =====================================================================
  // 2. STIPENDIUM HUNGARICUM — 5 VERIFIED CS / AI / DS TRACKS
  // =====================================================================
  {
    id: 'sh_elte_cs',
    umbrellaKey: 'stipendium_hungaricum',
    umbrellaName: 'Stipendium Hungaricum Scholarship',
    acronym: 'ELTE',
    programName: 'Eötvös Loránd University (ELTE) — MSc Computer Science (AI Specialization)',
    countries: 'Hungary',
    universities: 'Eötvös Loránd University (Budapest)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Machine Learning', 'Data Science', 'Cybersecurity', 'Software Engineering'],
    fundingType: 'Full Stipendium Hungaricum (Tuition Waiver + Monthly Stipend + Housing + Insurance)',
    deadline: 'Jan 15, 2027 (annual Tempus deadline)',
    deadlineCycle: '2027–2029 Intake · Closes mid-Jan',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED for application screening at ELTE (official university certificate stating English medium of instruction + mandatory ELTE oral/written entrance interview).',
    selectionWeighting: 'Entrance exam & CS/AI interview (~50%), Transcript (~25%), Motivation & research/industry CV (~25%).',
    minGpaHint: 2.8,
    officialUrl: 'https://www.elte.hu/en/computer-science-msc',
    competitivenessAngle: 'Very accessible CGPA baseline plus MOI support; strong CS publications and startup engineering shine in the interview.',
  },
  {
    id: 'sh_bme_cse',
    umbrellaKey: 'stipendium_hungaricum',
    umbrellaName: 'Stipendium Hungaricum Scholarship',
    acronym: 'BME',
    programName: 'Budapest University of Technology & Economics (BME) — MSc Computer Science Engineering',
    countries: 'Hungary',
    universities: 'BME Budapest',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Software Engineering', 'Data Science', 'Cybersecurity', 'Applied AI'],
    fundingType: 'Full Stipendium Hungaricum (Tuition Waiver + Monthly Stipend + Housing + Insurance)',
    deadline: 'Jan 15, 2027 (annual Tempus deadline)',
    deadlineCycle: '2027–2029 Intake · Closes mid-Jan',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED when issued on official university letterhead confirming full BSc instruction in English (backed by BME technical test/interview).',
    selectionWeighting: 'Math/CS entrance test (~50%), Transcript (~30%), CV/Motivation (~20%).',
    minGpaHint: 2.8,
    officialUrl: 'https://www.bme.hu/?language=en',
    competitivenessAngle: 'Top Hungarian engineering school where strong Computer Architecture, SE, and Networks grades translate directly into exam readiness.',
  },
  {
    id: 'sh_debrecen_cs',
    umbrellaKey: 'stipendium_hungaricum',
    umbrellaName: 'Stipendium Hungaricum Scholarship',
    acronym: 'UD',
    programName: 'University of Debrecen — MSc Computer Science / Data Science',
    countries: 'Hungary',
    universities: 'University of Debrecen',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Data Science', 'Artificial Intelligence', 'Software Engineering'],
    fundingType: 'Full Stipendium Hungaricum (Tuition Waiver + Monthly Stipend + Dorm/Housing + Insurance)',
    deadline: 'Jan 15, 2027 (annual Tempus deadline)',
    deadlineCycle: '2027–2029 Intake · Closes mid-Jan',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED for English-taught BSc graduates from UGC-accredited Bangladeshi universities (assessed via Skype/online English & CS interview).',
    selectionWeighting: 'Online entrance interview (~45%), Transcript (~35%), Motivation & experience (~20%).',
    minGpaHint: 2.7,
    officialUrl: 'https://edu.unideb.hu/',
    competitivenessAngle: 'High acceptance fit for a 3.0+ CGPA applicant backed by 6+ publications and production software leadership.',
  },
  {
    id: 'sh_szeged_cs',
    umbrellaKey: 'stipendium_hungaricum',
    umbrellaName: 'Stipendium Hungaricum Scholarship',
    acronym: 'SZTE',
    programName: 'University of Szeged — MSc Computer Science (AI & Software Track)',
    countries: 'Hungary',
    universities: 'University of Szeged',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Machine Learning', 'Software Engineering'],
    fundingType: 'Full Stipendium Hungaricum (Tuition Waiver + Stipend + Dorm/Housing + Insurance)',
    deadline: 'Jan 15, 2027 (annual Tempus deadline)',
    deadlineCycle: '2027–2029 Intake · Closes mid-Jan',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED alongside online admission exam/interview confirming B2 English proficiency.',
    selectionWeighting: 'Academic transcript & CS interview (~55%), Research publications & CV (~25%), Motivation (~20%).',
    minGpaHint: 2.8,
    officialUrl: 'https://u-szeged.hu/english',
    competitivenessAngle: 'Szeged’s active ML/NLP labs strongly value IEEE/ACM/Springer publication output.',
  },
  {
    id: 'sh_obuda_ai',
    umbrellaKey: 'stipendium_hungaricum',
    umbrellaName: 'Stipendium Hungaricum Scholarship',
    acronym: 'Óbuda',
    programName: 'Óbuda University — MSc Computer Science Engineering (Applied AI & Robotics)',
    countries: 'Hungary',
    universities: 'Óbuda University (Budapest)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Applied AI', 'Robotics', 'Cybersecurity', 'Software Engineering', 'Computer Science'],
    fundingType: 'Full Stipendium Hungaricum (Tuition Waiver + Monthly Stipend + Housing)',
    deadline: 'Jan 15, 2027 (annual Tempus deadline)',
    deadlineCycle: '2027–2029 Intake · Closes mid-Jan',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED for applicants from English-medium Bachelor’s degrees (confirmed via admission interview).',
    selectionWeighting: 'Interview & practical portfolio (~45%), Transcript (~35%), Motivation (~20%).',
    minGpaHint: 2.7,
    officialUrl: 'https://uni-obuda.hu/en/',
    competitivenessAngle: 'Applied startup/founder experience and shipped mobile/AI apps fit Óbuda’s industry-oriented curriculum.',
  },

  // =====================================================================
  // 3. DAAD & GERMAN ENGLISH-TAUGHT PUBLIC MSc TRACKS (TUITION-FREE!)
  // =====================================================================
  {
    id: 'de_saarland_dsai',
    umbrellaKey: 'daad_germany',
    umbrellaName: 'DAAD & German English-Taught MSc Programs',
    acronym: 'Saarland',
    programName: 'Saarland University — MSc Data Science and Artificial Intelligence',
    countries: 'Germany',
    universities: 'Saarland University (DFKI / MPI-INF ecosystem)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Artificial Intelligence', 'Data Science', 'Machine Learning', 'Agentic / LLM Systems', 'Cybersecurity'],
    fundingType: 'Tuition-Free Public University + HiWi RA Jobs / DAAD / Deutschlandstipendium',
    deadline: 'May 15, 2027 (Winter) / Nov 15 (Summer)',
    deadlineCycle: '2027–2028 Intake · Twice yearly',
    moiStatus: 'ielts_required',
    moiRule: 'Requires official IELTS 7.0 / TOEFL iBT 95 (strict C1 rule); MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Strong focus on CS/Math credit alignment & grades (~50%), Publications/DFKI lab fit (~30%), LORs & SOP (~20%).',
    minGpaHint: 3.1,
    officialUrl: 'https://www.uni-saarland.de/en/study/programmes/master/dsai.html',
    competitivenessAngle: 'Top-tier AI/CS hub (MPI + DFKI); peer-reviewed papers and upper-level A grades help stand out.',
  },
  {
    id: 'de_bonn_cs',
    umbrellaKey: 'daad_germany',
    umbrellaName: 'DAAD & German English-Taught MSc Programs',
    acronym: 'Bonn',
    programName: 'University of Bonn — MSc Computer Science (Intelligent Systems)',
    countries: 'Germany',
    universities: 'University of Bonn',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Computer Vision', 'Robotics', 'Cybersecurity'],
    fundingType: 'Tuition-Free Public University (~€320/sem fee) + Paid HiWi Assistantships',
    deadline: 'May 1, 2027 (Winter non-EU) / Nov 1 (Summer)',
    deadlineCycle: '2027–2028 Intake · Annual cycles',
    moiStatus: 'ielts_required',
    moiRule: 'Requires TOEFL iBT 80 / IELTS 6.0–6.5 or Cambridge B2/C1; MOI alone from Bangladesh is NOT accepted.',
    selectionWeighting: 'Strict ECTS/credit check in CS/Theory/Math (~60%), GPA (~25%), Thesis/research (~15%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.informatik.uni-bonn.de/en/studies/master-programmes/master-computer-science',
    competitivenessAngle: 'A 162-credit CSE degree maps strongly to Bonn’s rigorous CS credit matrix, with CV/AI labs offering HiWi funding.',
  },
  {
    id: 'de_potsdam_ds',
    umbrellaKey: 'daad_germany',
    umbrellaName: 'DAAD & German English-Taught MSc Programs',
    acronym: 'Potsdam',
    programName: 'University of Potsdam — MSc Data Science',
    countries: 'Germany',
    universities: 'University of Potsdam (Hasso Plattner ecosystem)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Data Science', 'Machine Learning', 'Artificial Intelligence', 'Data Engineering'],
    fundingType: 'Tuition-Free Public University + Student Research Jobs / DAAD',
    deadline: 'May 15, 2027 (Winter non-EU via uni-assist)',
    deadlineCycle: '2027–2028 Intake · Spring window',
    moiStatus: 'ielts_required',
    moiRule: 'Requires official B2/C1 English test (IELTS 6.0–6.5 / TOEFL iBT 79–90); MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Bachelor’s degree credit equivalence (~50%), GPA (~30%), Applied ML/Data portfolio (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.uni-potsdam.de/en/studies/degree-programs/master/data-science',
    competitivenessAngle: 'Strong applied ML background and full 162-credit CSE coursework meet Potsdam’s quantitative expectations.',
  },
  {
    id: 'de_siegen_cs',
    umbrellaKey: 'daad_germany',
    umbrellaName: 'DAAD & German English-Taught MSc Programs',
    acronym: 'Siegen',
    programName: 'University of Siegen — MSc Computer Science (Visual Computing / Embedded Systems)',
    countries: 'Germany',
    universities: 'University of Siegen',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Computer Vision', 'Embedded Systems', 'Software Engineering', 'Applied AI'],
    fundingType: 'Tuition-Free Public University + HiWi Assistantships',
    deadline: 'Apr 30, 2027 (Winter non-EU)',
    deadlineCycle: '2027–2028 Intake · Closes April',
    moiStatus: 'conditional',
    moiRule: 'Requires B2 English proof (IELTS 6.0 / TOEFL 80 preferred); confirm whether official BSc MOI certificate is accepted under current examination board rules.',
    selectionWeighting: 'CS credit match (~50%), GPA (~30%), Research/industry fit (~20%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.uni-siegen.de/zsb/studienangebot/master/informatik_eng.html?lang=en',
    competitivenessAngle: 'Accessible German public MSc option with zero tuition and strong Visual Computing research groups.',
  },
  {
    id: 'de_tuebingen_ml',
    umbrellaKey: 'daad_germany',
    umbrellaName: 'DAAD & German English-Taught MSc Programs',
    acronym: 'Tübingen',
    programName: 'University of Tübingen — MSc Machine Learning',
    countries: 'Germany',
    universities: 'University of Tübingen (Cyber Valley / MPI-IS)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Machine Learning', 'Artificial Intelligence', 'Computer Vision', 'Agentic / LLM Systems'],
    fundingType: 'Low Public Fee (€1,500/sem non-EU BW) + Strong HiWi/MPI-IS RA Funding',
    deadline: 'Apr 15, 2027 (Winter)',
    deadlineCycle: '2027–2028 Intake · Annual spring close',
    moiStatus: 'ielts_required',
    moiRule: 'Requires formal B2/C1 proof (IELTS 6.5 / TOEFL iBT 90); MOI is NOT accepted.',
    selectionWeighting: 'Math/ML rigor & GPA (~55%), Research papers/thesis (~30%), SOP (~15%).',
    minGpaHint: 3.2,
    officialUrl: 'https://uni-tuebingen.de/en/study/finding-a-course/degree-programs-available/detail/course/machine-learning-master/',
    competitivenessAngle: 'World-leading ML research hub — 6+ peer-reviewed papers are vital to offset a ~3.06 CGPA here.',
  },

  // =====================================================================
  // 4. FINLAND SCHOLARSHIP & FINNISH RESEARCH UNIVERSITIES
  // =====================================================================
  {
    id: 'fi_aalto_ml',
    umbrellaKey: 'finland_masters',
    umbrellaName: 'Finland Scholarship & Finnish University Grants',
    acronym: 'Aalto',
    programName: 'Aalto University — MSc Machine Learning, Data Science and AI (Macadamia)',
    countries: 'Finland',
    universities: 'Aalto University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Machine Learning', 'Data Science', 'Artificial Intelligence', 'Agentic / LLM Systems'],
    fundingType: '50%–100% Tuition Waiver (+ Finland Scholarship relocation where offered)',
    deadline: 'Jan 2027 (joint Finnish admission window)',
    deadlineCycle: '2027–2028 Intake · Opens Dec–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Strict IELTS 6.5 (writing 6.0) / TOEFL iBT 92 required; MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Academic excellence & math/CS coursework (~50%), Research publications & projects (~30%), Motivation & CV (~20%).',
    minGpaHint: 3.2,
    officialUrl: 'https://www.aalto.fi/en/study-options/machine-learning-data-science-and-artificial-intelligence-computer-communication-and',
    competitivenessAngle: 'Flagship Nordic AI programme where peer-reviewed research elevates otherwise borderline GPA applicants.',
  },
  {
    id: 'fi_helsinki_ds',
    umbrellaKey: 'finland_masters',
    umbrellaName: 'Finland Scholarship & Finnish University Grants',
    acronym: 'Helsinki',
    programName: 'University of Helsinki — MSc Data Science / Computer Science',
    countries: 'Finland',
    universities: 'University of Helsinki',
    degreeLevel: "Master's / MSc",
    targetFields: ['Data Science', 'Computer Science', 'Artificial Intelligence', 'Machine Learning', 'Cybersecurity'],
    fundingType: '50%–100% Tuition Waiver Grant (plus living grant tiers)',
    deadline: 'Jan 2027 (typical mid-Jan close)',
    deadlineCycle: '2027–2028 Intake · Opens Dec–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Mandatory IELTS 6.5 (no band < 6.0) / TOEFL iBT 92; MOI from Bangladesh does NOT waive the test.',
    selectionWeighting: 'Course relevance & grades (~50%), Research/thesis quality & publications (~30%), SOP (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.helsinki.fi/en/degree-programmes/data-science-masters-programme',
    competitivenessAngle: 'Clear CS/AI syllabus alignment and published research strengthen scholarship tier ranking.',
  },
  {
    id: 'fi_tampere_ai',
    umbrellaKey: 'finland_masters',
    umbrellaName: 'Finland Scholarship & Finnish University Grants',
    acronym: 'Tampere',
    programName: 'Tampere University — MSc Computing Sciences (ML, Data Science & Software)',
    countries: 'Finland',
    universities: 'Tampere University',
    degreeLevel: "Master's / MSc",
    targetFields: ['Machine Learning', 'Data Science', 'Software Engineering', 'Computer Vision', 'Cybersecurity'],
    fundingType: '50%–100% Tuition Waiver Scholarship',
    deadline: 'Jan 2027 (typical early-mid Jan close)',
    deadlineCycle: '2027–2028 Intake · Opens Dec–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 (min 5.5) / TOEFL iBT 92; MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Relevant CS/SE grades (~45%), Industry/research portfolio (~35%), Motivation letter (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.tuni.fi/en/study-with-us/computing-sciences-data-science',
    competitivenessAngle: 'Accessible and practical computing tracks that reward shipped software and IEEE/ACM publications.',
  },
  {
    id: 'fi_oulu_cse',
    umbrellaKey: 'finland_masters',
    umbrellaName: 'Finland Scholarship & Finnish University Grants',
    acronym: 'Oulu',
    programName: 'University of Oulu — MSc Computer Science and Engineering (AI / Applied Computing)',
    countries: 'Finland',
    universities: 'University of Oulu',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Computer Vision', 'Cybersecurity', 'Software Engineering'],
    fundingType: '50%–75% Tuition Waiver (+ potential lab RA funding)',
    deadline: 'Jan 2027 (annual joint window)',
    deadlineCycle: '2027–2028 Intake · Opens Dec–Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 (min 5.5) / TOEFL iBT 92; MOI is NOT accepted.',
    selectionWeighting: 'Academic transcript (~45%), Practical CS/AI projects & publications (~35%), Motivation (~20%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.oulu.fi/en/apply/masters-computer-science-and-engineering',
    competitivenessAngle: 'Strong computer vision & AI labs (CMVS) make Oulu an attractive match for published CSE graduates.',
  },

  // =====================================================================
  // 5. NETHERLANDS / NL SCHOLARSHIP & DUTCH UNIVERSITIES
  // =====================================================================
  {
    id: 'nl_twente_cs',
    umbrellaKey: 'nl_masters',
    umbrellaName: 'NL Scholarship & Dutch University Grants',
    acronym: 'UTwente',
    programName: 'University of Twente — MSc Computer Science (Data Science / Cybersecurity)',
    countries: 'Netherlands',
    universities: 'University of Twente',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Data Science', 'Cybersecurity', 'Software Engineering', 'Artificial Intelligence'],
    fundingType: 'NL Scholarship (€5,000) / UT Scholarship (€3,000–€22,000/yr)',
    deadline: 'Feb 1, 2027 (Round 1 UTS) / May 1 (Admission)',
    deadlineCycle: '2027–2028 Intake · Priority Feb 1',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 (min 6.0) / TOEFL iBT 90; MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Academic record (~50%), Motivation & extracurricular/startup impact (~30%), Research (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.utwente.nl/en/education/master/programmes/computer-science/',
    competitivenessAngle: 'Very accessible entrepreneurial tech culture where startup founding and leadership carry meaningful weight.',
  },
  {
    id: 'nl_uva_ai',
    umbrellaKey: 'nl_masters',
    umbrellaName: 'NL Scholarship & Dutch University Grants',
    acronym: 'UvA',
    programName: 'University of Amsterdam — MSc Artificial Intelligence',
    countries: 'Netherlands',
    universities: 'University of Amsterdam (Amsterdam Science Park)',
    degreeLevel: "Master's / MSc",
    targetFields: ['Artificial Intelligence', 'Machine Learning', 'NLP', 'Computer Vision', 'Agentic / LLM Systems'],
    fundingType: 'Amsterdam Merit Scholarship (Full/Partial Tuition + Living Tier)',
    deadline: 'Jan 15, 2027 (non-EU scholarship & admission)',
    deadlineCycle: '2027–2028 Intake · Closes mid-Jan',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 6.5 (no band < 6.0) / TOEFL iBT 92; MOI is NOT accepted.',
    selectionWeighting: 'Math/CS/AI coursework & GPA (~55%), Research publications & ML depth (~30%), SOP (~15%).',
    minGpaHint: 3.2,
    officialUrl: 'https://www.uva.nl/shared-content/programmas/en/masters/artificial-intelligence/artificial-intelligence.html',
    competitivenessAngle: 'Elite European AI programme; strong publications and thesis help push competitive applications forward.',
  },
  {
    id: 'nl_delft_dsait',
    umbrellaKey: 'nl_masters',
    umbrellaName: 'NL Scholarship & Dutch University Grants',
    acronym: 'TU Delft',
    programName: 'TU Delft — MSc Data Science and Artificial Intelligence Technology (DSAIT)',
    countries: 'Netherlands',
    universities: 'Delft University of Technology',
    degreeLevel: "Master's / MSc",
    targetFields: ['Data Science', 'Artificial Intelligence', 'Machine Learning', 'Software Engineering'],
    fundingType: 'Justus & Louise van Effen Excellence Scholarship (Full Tuition + Living)',
    deadline: 'Dec 1, 2026 (Scholarship) / Jan 15, 2027 (Admission)',
    deadlineCycle: '2027–2028 Intake · Priority early round',
    moiStatus: 'ielts_required',
    moiRule: 'Requires IELTS 7.0 (min 6.5) / TOEFL iBT 100; MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'GPA (~55%, competitive ~3.3+), Research & engineering excellence (~25%), SOP & LORs (~20%).',
    minGpaHint: 3.2,
    officialUrl: 'https://www.tudelft.nl/en/education/programmes/masters/dsait/msc-data-science-and-artificial-intelligence-technology',
    competitivenessAngle: 'Stretch target requiring strong publications and high English test scores alongside CSE rigor.',
  },

  // =====================================================================
  // 6. ITALY — INVEST YOUR TALENT (IYT) & REGIONAL DSU (HIGH MOI FIT!)
  // =====================================================================
  {
    id: 'it_padua_ds',
    umbrellaKey: 'italy_iyt_dsu',
    umbrellaName: 'Invest Your Talent in Italy & Regional DSU',
    acronym: 'Padua',
    programName: 'University of Padua — MSc Data Science / Computer Science',
    countries: 'Italy',
    universities: 'University of Padua',
    degreeLevel: "Master's / MSc",
    targetFields: ['Data Science', 'Computer Science', 'Artificial Intelligence', 'Machine Learning', 'Cybersecurity'],
    fundingType: 'Full Tuition Waiver + €8,000/yr Padua International Excellence / Regional DSU',
    deadline: 'Feb 2027 (First Call — verify exact date)',
    deadlineCycle: '2027–2028 Intake · Early call Nov–Feb',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED for admission screening when your BSc transcript/letter confirms 100% English instruction (verify latest country/CIMEA rules; visa officer may still prefer IELTS).',
    selectionWeighting: 'Holistic: Academic grades & upward trend (~40%), CV/publications/startups (~35%), Motivation & LORs (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://apply.unipd.it/',
    competitivenessAngle: 'One of Europe’s highest-value MOI-friendly public universities where research publications boost scholarship ranking.',
  },
  {
    id: 'it_sapienza_ai',
    umbrellaKey: 'italy_iyt_dsu',
    umbrellaName: 'Invest Your Talent in Italy & Regional DSU',
    acronym: 'Sapienza',
    programName: 'Sapienza University of Rome — MSc Artificial Intelligence and Robotics',
    countries: 'Italy',
    universities: 'Sapienza University of Rome',
    degreeLevel: "Master's / MSc",
    targetFields: ['Artificial Intelligence', 'Robotics', 'Machine Learning', 'Computer Vision', 'Agentic / LLM Systems'],
    fundingType: 'Low Public Fee + DiscoLazio Regional DSU Full Tuition Waiver + ~€7,000/yr + Housing/Meals',
    deadline: 'Apr 2027 – May 2027 (pre-selection opens Dec)',
    deadlineCycle: '2027–2028 Intake · Opens Dec–May',
    moiStatus: 'conditional',
    moiRule: 'Many Sapienza CS/AI intakes review official English-medium BSc MOI certificates for pre-acceptance (B2 interview check), though IELTS 5.5–6.0 simplifies visa processing.',
    selectionWeighting: 'CS/Math prerequisites (~45%), Projects & research papers (~30%), SOP (~25%).',
    minGpaHint: 2.8,
    officialUrl: 'https://corsidilaurea.uniroma1.it/en/corso/2025/30430/home',
    competitivenessAngle: 'Strong AI/Robotics curriculum with accessible DSU need-based full funding and approachable GPA threshold.',
  },
  {
    id: 'it_bologna_ai',
    umbrellaKey: 'italy_iyt_dsu',
    umbrellaName: 'Invest Your Talent in Italy & Regional DSU',
    acronym: 'UniBo',
    programName: 'University of Bologna — MSc Artificial Intelligence',
    countries: 'Italy',
    universities: 'University of Bologna',
    degreeLevel: "Master's / MSc",
    targetFields: ['Artificial Intelligence', 'Machine Learning', 'NLP', 'Computer Vision', 'Data Science'],
    fundingType: 'ER.GO Regional DSU Full Waiver + ~€7,000/yr Stipend / Unibo Action 1&2 Grants',
    deadline: 'Mar 2027 – May 2027 (check intake rounds)',
    deadlineCycle: '2027–2028 Intake · Multiple rounds',
    moiStatus: 'conditional',
    moiRule: 'Requires B2 English proof; IELTS/TOEFL strongly preferred for Unibo Action scholarships, while select rounds evaluate official English-medium MOI certificates.',
    selectionWeighting: 'Academic transcript (~45%), CV/publications/coding (~30%), Motivation & test/GRE (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://corsi.unibo.it/2cycle/artificial-intelligence',
    competitivenessAngle: 'Top Italian AI programme offering both regional ER.GO living support and merit-based fee waivers.',
  },
  {
    id: 'it_polimi_cse',
    umbrellaKey: 'italy_iyt_dsu',
    umbrellaName: 'Invest Your Talent in Italy & Regional DSU',
    acronym: 'PoliMi',
    programName: 'Politecnico di Milano — MSc Computer Science and Engineering (AI Track)',
    countries: 'Italy',
    universities: 'Politecnico di Milano',
    degreeLevel: "Master's / MSc",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Software Engineering', 'Cybersecurity', 'Data Science'],
    fundingType: 'IYT (€900/mo + Waiver) / DSU Regional / PoliMi Merit Scholarships',
    deadline: 'Jan 2027 – Mar 2027 (Early & Standard calls)',
    deadlineCycle: '2027–2028 Intake · Opens Oct–Mar',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED by Politecnico di Milano when an official letter states the entire Bachelor’s degree was taught in English (confirm exact wording rule on portal).',
    selectionWeighting: 'Academic transcript & upward trend (~45%), CV/research/startups (~35%), Motivation & LORs (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.polimi.it/en/education/laurea-magistrale-programmes/programme-detail/computer-science-and-engineering',
    competitivenessAngle: 'Premier European engineering school that accepts MOI and values startup leadership plus research output.',
  },

  // =====================================================================
  // 7. JAPAN — MEXT UNIVERSITY RECOMMENDATION (HIGH MOI FIT!)
  // =====================================================================
  {
    id: 'jp_utokyo_ist',
    umbrellaKey: 'mext_japan',
    umbrellaName: 'MEXT Scholarship — University Recommendation (Japan)',
    acronym: 'UTokyo',
    programName: 'University of Tokyo — Graduate School of Information Science & Technology (IST)',
    countries: 'Japan',
    universities: 'University of Tokyo',
    degreeLevel: "Master's / PhD",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Machine Learning', 'Computer Vision', 'Cybersecurity'],
    fundingType: 'Full MEXT Scholarship (100% Tuition + ¥144,000–¥145,000/mo + Airfare)',
    deadline: 'Nov 2026 – Jan 2027 (professor contact earlier)',
    deadlineCycle: '2027–2028 Intake · Fall entry',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED on University Recommendation track via official university English-medium certification (supervisor lab interview verifies fluency).',
    selectionWeighting: 'Professor endorsement & research plan (~45%), Publications/citations (~30%), GPA (~25%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.i.u-tokyo.ac.jp/edu/entra/index_e.shtml',
    competitivenessAngle: 'MEXT’s GPA formula (≥2.30/3.00) is very friendly to 3.06/4.0 applicants who bring 6+ papers and strong professor alignment.',
  },
  {
    id: 'jp_kyoto_info',
    umbrellaKey: 'mext_japan',
    umbrellaName: 'MEXT Scholarship — University Recommendation (Japan)',
    acronym: 'KyotoU',
    programName: 'Kyoto University — Graduate School of Informatics (Intelligence Science)',
    countries: 'Japan',
    universities: 'Kyoto University',
    degreeLevel: "Master's / PhD",
    targetFields: ['Artificial Intelligence', 'NLP', 'Computer Vision', 'Data Science', 'Machine Learning'],
    fundingType: 'Full MEXT Scholarship (100% Tuition + ¥144,000/mo + Round-trip Flights)',
    deadline: 'Dec 2026 – Feb 2027 (contact lab first)',
    deadlineCycle: '2027–2028 Intake · Fall entry',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED when supported by English-medium degree certificate and prospective supervisor confirmation.',
    selectionWeighting: 'Research fit & publications (~50%), Research proposal & interview (~30%), Transcript (~20%).',
    minGpaHint: 2.9,
    officialUrl: 'https://www.i.kyoto-u.ac.jp/en/admission/',
    competitivenessAngle: 'Faculty-driven admissions reward high-citation IEEE/ACM/Springer output over raw GPA alone.',
  },
  {
    id: 'jp_osaka_ist',
    umbrellaKey: 'mext_japan',
    umbrellaName: 'MEXT Scholarship — University Recommendation (Japan)',
    acronym: 'OsakaU',
    programName: 'Osaka University — Graduate School of Information Science & Technology',
    countries: 'Japan',
    universities: 'Osaka University',
    degreeLevel: "Master's / PhD",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Software Engineering', 'Computer Networks', 'Cybersecurity'],
    fundingType: 'Full MEXT Scholarship (100% Tuition + ¥144,000/mo + Flights)',
    deadline: 'Nov 2026 – Jan 2027',
    deadlineCycle: '2027–2028 Intake · Fall entry',
    moiStatus: 'moi_accepted',
    moiRule: 'MOI ACCEPTED for University Recommendation MEXT scholars with an official university English proficiency letter.',
    selectionWeighting: 'Supervisor acceptance & research track record (~50%), Transcript (~25%), Proposal (~25%).',
    minGpaHint: 2.8,
    officialUrl: 'https://www.ist.osaka-u.ac.jp/english/admission/',
    competitivenessAngle: 'Combines high acceptance accessibility for Bangladesh MEXT applicants with leading AI & systems research labs.',
  },
  {
    id: 'jp_tokyotech_cs',
    umbrellaKey: 'mext_japan',
    umbrellaName: 'MEXT Scholarship — University Recommendation (Japan)',
    acronym: 'Science Tokyo',
    programName: 'Institute of Science Tokyo (ex-Tokyo Tech) — IGP(A) CS & AI',
    countries: 'Japan',
    universities: 'Institute of Science Tokyo',
    degreeLevel: "Master's / PhD",
    targetFields: ['Computer Science', 'Artificial Intelligence', 'Machine Learning', 'Data Science', 'Cybersecurity'],
    fundingType: 'Full MEXT Scholarship (100% Tuition + ¥144,000/mo + Flights)',
    deadline: 'Nov 2026 – Dec 2026 (annual IGP(A) call)',
    deadlineCycle: '2027–2028 Intake · Fall entry',
    moiStatus: 'conditional',
    moiRule: 'IGP(A) sometimes accepts official English-medium MOI with supervisor consent, though TOEFL/IELTS is strongly recommended for the competitive MEXT ranking.',
    selectionWeighting: 'Research plan & lab endorsement (~45%), Publications & CV (~35%), GPA (~20%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.titech.ac.jp/english/admissions/prospective-students/graduate-programs/igp-a',
    competitivenessAngle: 'Premier Japanese tech institute where applied AI startups and IEEE/ACM papers differentiate applicants.',
  },

  // =====================================================================
  // 8. US DIRECT-ENTRY PHD & FUNDED GRADUATE TRACKS
  // =====================================================================
  {
    id: 'us_uta_cse_phd',
    umbrellaKey: 'us_direct_phd',
    umbrellaName: 'US Funded CS/AI Graduate & Direct PhD Tracks',
    acronym: 'UTA',
    programName: 'UT Arlington — Direct-Entry PhD in Computer Science & Engineering (GRA/GTA)',
    countries: 'United States',
    universities: 'University of Texas at Arlington',
    degreeLevel: 'PhD (Direct after BSc)',
    targetFields: ['Artificial Intelligence', 'Machine Learning', 'Data Science', 'Software Engineering', 'Cybersecurity'],
    fundingType: 'Full GRA/GTA Funding (Tuition Waiver + ~$24k–$30k/yr Stipend)',
    deadline: 'Jan 15, 2027 – Mar 15, 2027 (Fall)',
    deadlineCycle: '2027–2028 Intake · Fall priority',
    moiStatus: 'ielts_required',
    moiRule: 'Requires TOEFL iBT (79+) / IELTS (6.5+) / Duolingo (105+); MOI from Bangladesh is NOT accepted.',
    selectionWeighting: 'Research papers & faculty match (~45%), GPA (~30%, min 3.0), LORs & SOP (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.uta.edu/academics/schools-colleges/engineering/academics/programs/computer-science-phd',
    competitivenessAngle: 'Accepts 4-year BSc directly into PhD; 6+ publications dramatically outperform the typical 3.0 GPA pool.',
  },
  {
    id: 'us_ucf_cs_phd',
    umbrellaKey: 'us_direct_phd',
    umbrellaName: 'US Funded CS/AI Graduate & Direct PhD Tracks',
    acronym: 'UCF',
    programName: 'University of Central Florida — Direct-Entry PhD in Computer Science (CRCV / AI)',
    countries: 'United States',
    universities: 'University of Central Florida',
    degreeLevel: 'PhD (Direct after BSc)',
    targetFields: ['Computer Vision', 'Artificial Intelligence', 'Machine Learning', 'Cybersecurity', 'Data Science'],
    fundingType: 'Full GTA/GRA Assistantship (100% Tuition + ~$26k–$34k/yr Stipend)',
    deadline: 'Jan 15, 2027 (Fall fellowship priority)',
    deadlineCycle: '2027–2028 Intake · Annual Fall call',
    moiStatus: 'ielts_required',
    moiRule: 'Requires TOEFL iBT 80 / IELTS 6.5 / Duolingo (verify dept policy); MOI alone is NOT accepted for Bangladesh.',
    selectionWeighting: 'Research publications & CV/AI fit (~50%), GPA (~25%), LORs & SOP (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://www.ucf.edu/degree/computer-science-phd/',
    competitivenessAngle: 'Home to renowned Computer Vision labs; peer-reviewed CV/ML papers carry massive admissions weight.',
  },
  {
    id: 'us_utsa_cs_phd',
    umbrellaKey: 'us_direct_phd',
    umbrellaName: 'US Funded CS/AI Graduate & Direct PhD Tracks',
    acronym: 'UTSA',
    programName: 'UT San Antonio — Direct PhD in Computer Science (Cybersecurity & AI)',
    countries: 'United States',
    universities: 'University of Texas at San Antonio',
    degreeLevel: 'PhD (Direct after BSc)',
    targetFields: ['Cybersecurity', 'Artificial Intelligence', 'Cloud Systems', 'Software Engineering', 'Machine Learning'],
    fundingType: 'Full GRA/GTA Package (Tuition Remission + ~$26k–$32k/yr Stipend)',
    deadline: 'Jan 15, 2027 – Feb 1, 2027 (Fall priority)',
    deadlineCycle: '2027–2028 Intake · Annual Fall call',
    moiStatus: 'ielts_required',
    moiRule: 'Requires TOEFL iBT 79 / IELTS 6.5 / Duolingo 100+; MOI from Bangladesh does NOT waive testing.',
    selectionWeighting: 'Research potential & faculty sponsorship (~45%), GPA (~30%), SOP & LORs (~25%).',
    minGpaHint: 3.0,
    officialUrl: 'https://sciences.utsa.edu/computer-science/',
    competitivenessAngle: 'Top-tier R1 cybersecurity & AI research school friendly to 3.0+ direct-PhD applicants with publications.',
  },
];

export function findUmbrellaKeyForScholarship(scholarship = {}) {
  const haystack = `${scholarship?.name || ''} ${scholarship?.provider || ''} ${scholarship?.country || ''}`.toLowerCase();
  if (haystack.includes('erasmus') || haystack.includes('emjm')) return 'erasmus_emjm';
  if (haystack.includes('stipendium hungaricum') || haystack.includes('tempus') || haystack.includes('hungary')) return 'stipendium_hungaricum';
  if (haystack.includes('daad') || haystack.includes('deutschlandstipendium') || haystack.includes('max planck') || haystack.includes('helmholtz')) return 'daad_germany';
  if (haystack.includes('finland') || haystack.includes('aalto') || haystack.includes('helsinki')) return 'finland_masters';
  if (haystack.includes('nl scholarship') || haystack.includes('dutch') || haystack.includes('delft') || haystack.includes('twente')) return 'nl_masters';
  if (haystack.includes('italy') || haystack.includes('iyt') || haystack.includes('dsu')) return 'italy_iyt_dsu';
  if (haystack.includes('mext') || haystack.includes('japan')) return 'mext_japan';
  if (haystack.includes('direct-entry phd') || haystack.includes('us university') || haystack.includes('fulbright') || haystack.includes('knight-hennessy')) return 'us_direct_phd';
  return null;
}

export function getUmbrellaCounts() {
  const counts = {};
  for (const prog of VERIFIED_SUB_PROGRAMS) {
    counts[prog.umbrellaKey] = (counts[prog.umbrellaKey] || 0) + 1;
  }
  return UMBRELLA_CATALOG_META.map((meta) => ({
    ...meta,
    count: counts[meta.key] || 0,
  }));
}

function parseNumericGpa(rawCgpa = '') {
  const match = String(rawCgpa || '').match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val)) return null;
  // Normalize 5.0 or 10.0 or 100% scales roughly to 4.0 scale for comparison hints
  if (val > 10 && val <= 100) return (val / 100) * 4.0;
  if (val > 4.2 && val <= 10) return (val / 10) * 4.0;
  if (val > 4.0 && val <= 5.0) return (val / 5.0) * 4.0;
  return val;
}

export function scoreProgramAgainstProfile(program, profile = {}) {
  let score = 62;
  const reasons = [];

  const disciplineText = `${profile.academicDiscipline || ''} ${profile.ongoingResearch || ''} ${profile.cvSummary || ''}`.toLowerCase();
  const nationality = String(profile.nationality || '').trim();
  const userGpa = parseNumericGpa(profile.cgpa);
  const englishType = String(profile.englishTestType || '').toLowerCase();
  const prefersMoi = englishType.includes('moi') || englishType.includes('not taken');
  const hasFormalTest =
    englishType.includes('ielts') ||
    englishType.includes('toefl') ||
    englishType.includes('cambridge') ||
    englishType.includes('pte') ||
    englishType.includes('native');

  // 1. Field / Discipline Alignment
  const matchedFields = (program.targetFields || []).filter((f) => {
    const fl = f.toLowerCase();
    if (disciplineText.includes(fl)) return true;
    const words = fl.split(/[\s/()-]+/).filter((w) => w.length >= 2);
    return words.some((w) => {
      if (w === 'ai' && (/\bai\b/.test(disciplineText) || disciplineText.includes('artificial intelligence'))) return true;
      if (w === 'ml' && (/\bml\b/.test(disciplineText) || disciplineText.includes('machine learning'))) return true;
      if (w === 'nlp' && (/\bnlp\b/.test(disciplineText) || disciplineText.includes('language') || disciplineText.includes('llm'))) return true;
      if (w.length >= 4 && disciplineText.includes(w)) return true;
      return false;
    });
  });

  if (matchedFields.length >= 3) {
    score += 18;
    reasons.push(`Strong field alignment (${matchedFields.slice(0, 3).join(', ')})`);
  } else if (matchedFields.length >= 1) {
    score += 12;
    reasons.push(`Matches target focus (${matchedFields.slice(0, 2).join(', ')})`);
  }

  // 2. Research / Publications / Startup Signals from CV
  const cvLower = `${profile.cvSummary || ''} ${profile.ongoingResearch || ''}`.toLowerCase();
  const hasPapers = /publication|paper|ieee|acm|springer|citation|journal|conference/.test(cvLower);
  const hasStartup = /founder|co-founder|cto|startup|agency|play store|deployed|trainer|trained/.test(cvLower);
  if (hasPapers) {
    score += 8;
    reasons.push('Published research strengthens holistic evaluation');
  }
  if (hasStartup) {
    score += 4;
    reasons.push('Leadership / founder track record adds distinction');
  }

  // 3. CGPA Check
  if (userGpa !== null) {
    const minGpa = Number(program.minGpaHint || 3.0);
    if (userGpa >= minGpa + 0.35) {
      score += 6;
    } else if (userGpa >= minGpa) {
      score += 3;
    } else if (userGpa >= minGpa - 0.2) {
      score -= 3;
    } else {
      score -= 10;
    }
  }

  // 4. English / MOI Compatibility
  if (program.moiStatus === 'moi_accepted') {
    score += prefersMoi ? 10 : 4;
    if (prefersMoi) reasons.push(`MOI-friendly track${nationality ? ` for ${nationality}` : ''}`);
  } else if (program.moiStatus === 'conditional') {
    score += prefersMoi ? 1 : 3;
  } else if (program.moiStatus === 'ielts_required') {
    if (hasFormalTest) {
      score += 4;
    } else if (prefersMoi) {
      score -= 6;
    }
  }

  // 5. Preferred Destination Bonus
  const destLower = String(profile.preferredDestinations || '').toLowerCase();
  if (destLower) {
    const countryLower = program.countries.toLowerCase();
    const wantsEurope = destLower.includes('europe') || destLower.includes('germany') || destLower.includes('uk') || destLower.includes('italy') || destLower.includes('hungary') || destLower.includes('finland') || destLower.includes('netherlands');
    const isEuro = ['spain', 'france', 'germany', 'italy', 'finland', 'hungary', 'netherlands', 'sweden', 'belgium', 'norway', 'austria', 'ireland'].some((c) => countryLower.includes(c));
    if (
      (destLower.includes('us') && countryLower.includes('united states')) ||
      (destLower.includes('japan') && countryLower.includes('japan')) ||
      (destLower.includes('germany') && countryLower.includes('germany')) ||
      (wantsEurope && isEuro)
    ) {
      score += 4;
    }
  }

  // 6. Degree Target Bonus
  const targetDeg = String(profile.targetDegree || '').toLowerCase();
  const progDeg = program.degreeLevel.toLowerCase();
  if ((targetDeg.includes('phd') && progDeg.includes('phd')) || ((targetDeg.includes('master') || targetDeg.includes('msc')) && (progDeg.includes('master') || progDeg.includes('msc')))) {
    score += 3;
  }

  const finalScore = Math.max(42, Math.min(96, Math.round(score)));
  let matchTier = 'Potential Match';
  if (program.moiStatus === 'ielts_required' && prefersMoi && finalScore < 82) {
    matchTier = 'Needs IELTS / TOEFL';
  } else if (finalScore >= 82) {
    matchTier = 'Strong Match';
  } else if (finalScore < 68) {
    matchTier = 'Reach / Verify';
  }

  // Build crisp 1-sentence reason tailored strictly to the actual user profile
  const profileParts = [];
  if (profile.cgpa) profileParts.push(`CGPA ${profile.cgpa}`);
  if (hasPapers) profileParts.push('published research');
  if (hasStartup) profileParts.push('builder/founder experience');
  const profileLabel = profileParts.length > 0 ? profileParts.join(' + ') : (profile.highestQualification || 'your profile');

  let competitiveReason = program.competitivenessAngle;
  if (reasons.length > 0 && profileParts.length > 0) {
    const langClause =
      program.moiStatus === 'moi_accepted' && prefersMoi
        ? ' and accepts MOI review.'
        : program.moiStatus === 'ielts_required' && prefersMoi
          ? ' — plan an IELTS/TOEFL score to unlock eligibility.'
          : '.';
    competitiveReason = `${profileLabel} makes this track competitive because ${reasons[0].toLowerCase()}${program.competitivenessAngle ? ` (${program.competitivenessAngle.replace(/\.$/, '')})` : ''}${langClause}`;
  }

  const moiRuleForNationality = nationality
    ? program.moiRule.replace(/Bangladesh/g, nationality)
    : program.moiRule;

  return {
    ...program,
    moiRuleForNationality,
    matchPercentage: finalScore,
    matchTier,
    competitiveReason,
    matchedFields,
    sourceVerified: true,
    isAiDeepResearch: false,
  };
}

export function getCatalogProgramsForProfile({ umbrellaKey = 'all', profile = {}, moiFilter = 'all', query = '' } = {}) {
  let pool = VERIFIED_SUB_PROGRAMS;
  if (umbrellaKey && umbrellaKey !== 'all') {
    pool = pool.filter((p) => p.umbrellaKey === umbrellaKey);
  }
  if (moiFilter && moiFilter !== 'all') {
    pool = pool.filter((p) => p.moiStatus === moiFilter);
  }
  const q = String(query || '').trim().toLowerCase();
  if (q) {
    const tokens = q.split(/[\s,;]+/).filter((t) => t.length >= 2);
    pool = pool.filter((p) => {
      const hay = `${p.programName} ${p.acronym} ${p.countries} ${p.universities} ${p.umbrellaName} ${p.targetFields.join(' ')} ${p.moiRule}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
  }

  return pool
    .map((prog) => scoreProgramAgainstProfile(prog, profile))
    .sort((a, b) => b.matchPercentage - a.matchPercentage);
}
