import type { BlockSpec } from './blocks-admission.js'

const MAJOR = { label: 'BS in Computer Science & Engineering', url: 'https://www.lsu.edu/eng/cse/programs/undergraduate_program/undergraduate_major.php' }
const FLOWCHARTS = { label: 'Flowcharts and concentrations', url: 'https://www.lsu.edu/eng/current/resources/flowcharts.php' }
const CATALOG = { label: 'LSU course catalog', url: 'https://www.lsu.edu/academics/catalogs.php' }

/** Blocks about the BS in Computer Science & Engineering itself, shared by its freshman, transfer and re-entry roadmaps. */
export const CSE_BLOCKS: BlockSpec[] = [
  {
    slug: 'cse-degree-overview',
    title: 'CSE degree requirements',
    steps: [
      {
        id: 'cd1',
        type: 'key_step',
        title: 'Core CSE courses (36 credits)',
        details: `The BS in Computer Science & Engineering builds on abstraction, complexity analysis and evolving software systems. The core is **36 credits**:

| Course | Title | Credits |
| --- | --- | --- |
| CSC 1350 | Computer Science I for Majors | 4 |
| CSC 1351 | Computer Science II for Majors | 4 |
| CSC 2259 | Discrete Structures | 3 |
| CSC 2262 | Numerical Methods | 3 |
| CSC 3102 | Advanced Data Structures & Algorithmic Analysis | 3 |
| CSC 3200 | Ethics in Computing | 1 |
| CSC 3380 | Object Oriented Design | 3 |
| CSC 3501 | Computer Organization & Design | 3 |
| CSC 4101 | Programming Languages | 3 |
| CSC 4103 | Operating Systems | 3 |
| CSC 4330 | Software Systems | 3 |
| CSC 4402 | Introduction to Database Management | 3 |

You also take **3 credits of a 2000-level CS course** and **3 credits of a 3000-level CS course**.`,
        links: [MAJOR, CATALOG],
      },
      {
        id: 'cd2',
        type: 'key_step',
        title: 'Math requirements (17 credits)',
        details: `| Course | Title | Credits |
| --- | --- | --- |
| MATH 1550 or 1551 | Analytic Geometry & Calculus I (or Honors) | 5 |
| MATH 1552 | Analytic Geometry & Calculus II | 5 |
| MATH 2090 | Elementary Differential Equations and Linear Algebra | 4 |
| IE 3302 | Engineering Statistics | 3 |

You need a qualifying **ALEKS placement score** (or credit) to start MATH 1550, so plan the placement test before your first semester.`,
        links: [MAJOR],
      },
      {
        id: 'cd3',
        type: 'mandatory',
        title: 'Science and general education',
        details: `- **English:** ENGL 1001 and ENGL 2000 (3 credits each).
- **General education:** Humanities (9 credits), Social Science I and II (6), Art (3).
- **Biology:** BIOL 1001 or BIOL 1201 (3).
- **Science:** three natural science courses and **two matching labs** in total. One course must be BIOL 1001 or 1201. The other sequence is two courses with labs from **physics, chemistry, astronomy or geology**. Geography and physical science do not count.
- **Footnote on the humanities credits:** one course must be English (other than 1001 or 2000) or an honors course, one must be a **Communication Studies** course, and the last can be any general education humanities course.`,
        links: [MAJOR],
      },
      {
        id: 'cd4',
        type: 'mandatory',
        title: 'Technical electives (6 credits)',
        details: `Take **6 credits** of technical electives. At least **one 3-credit elective must come from Group A**; the other credits can come from Group A or Group B.

- **Group A** (2000-level and above) includes CSC and most engineering, math, science, economics and finance courses, plus selected ISDS courses.
- **Group B** is mostly art, digital media, music and English courses related to computing.

The exact course lists are on the major page and in the catalog. Ask your advisor which electives fit your concentration.`,
        links: [MAJOR, CATALOG],
      },
      {
        id: 'cd5',
        type: 'callout',
        title: 'What LSU does not publish',
        details: `The CSE major page does **not** state a total credit-hour requirement, a minimum GPA, direct-admit criteria for CSE, or math placement rules. Treat the university admission rules as the entry rules, and ask CSE or College of Engineering advising if you need an answer on any of these.`,
        links: [{ label: 'CSE undergraduate advising', url: 'https://www.lsu.edu/eng/cse/students/undergraduate_advising.php' }, { label: 'Accreditation and enrollment', url: 'https://www.lsu.edu/eng/cse/about/accreditationandenrollment.php' }],
      },
    ],
  },
  {
    slug: 'cse-concentrations',
    title: 'CSE concentrations',
    steps: [
      {
        id: 'cc1',
        type: 'key_step',
        title: 'Choose a concentration',
        details: `A concentration focuses your upper-level electives. CSE offers four CS concentrations and a **Second Discipline** option. You do not need to choose when you apply. Look at the flowchart for each one and decide with your advisor during your first two years.`,
        links: [FLOWCHARTS, MAJOR],
      },
      {
        id: 'cc2',
        type: 'optional',
        title: 'Cloud Computing & Networking',
        details: `**Required (3 credits each):** CSC 2610 Cloud Fundamentals and Web Programming, CSC 4501 Computer Networks, CSC 4562 Mobile Security and Applied Cryptography, CSC 4610 Virtualization and Cloud Systems.

**Plus two 3-credit electives** from a list that includes CSC 3304, 4362, 4444, 4512, 4585, 4762, EE 4625 and 4660, IE 4426, ISDS 4120 and 4123, and several MATH 4000-level courses.`,
        links: [MAJOR, FLOWCHARTS],
      },
      {
        id: 'cc3',
        type: 'optional',
        title: 'Cybersecurity',
        details: `**Required (3 credits each):** CSC 2362, 3304, 4360, 4362, 4501 and 4562.

**Plus one 3-credit elective** from CSC 3730, 4243, 4444, 4610, 4762, IE 4462 or IE 4466.

LSU also runs a Cybersecurity Clinic and takes part in the Scholarship for Service program.`,
        links: [MAJOR, { label: 'Scholarships for Service', url: 'https://www.lsu.edu/cybersecurity/scholarships-for-service/index.php' }],
      },
      {
        id: 'cc4',
        type: 'optional',
        title: 'Data Science & Analytics',
        details: `**Required (3 credits each):** CSC 2730, 3730, 4343 and 4740.

**Plus one 3-credit elective** from CSC 4444, 4501, 4512, 4610, 4762, selected ISDS courses (3105, 4118, 4141) or MATH 4024 and 4025.`,
        links: [MAJOR, FLOWCHARTS],
      },
      {
        id: 'cc5',
        type: 'optional',
        title: 'Software Engineering',
        details: `**Required (3 credits each):** CSC 3304, CSC 4332 Software Quality & Testing, and CSC 4351 Computer Construction.

**Electives** come from a longer list of CSC 4000-level courses (such as 4243, 4263, 4356, 4357, 4360, 4362, 4370, 4444, 4501, 4585, 4610, 4740, 4890), selected EE, IE and ISDS courses.`,
        links: [MAJOR, FLOWCHARTS],
      },
      {
        id: 'cc6',
        type: 'optional',
        title: 'Second Discipline',
        details: `Take **15 credit hours in an approved concentration in a single discipline outside the CS department**, approved by a departmental advisor. The major page suggests economics, mathematics, physics, biology, digital media and information systems (ISDS) as popular choices. Pick this if you want to apply computing to another field.`,
        links: [MAJOR],
      },
    ],
  },
  {
    slug: 'cse-first-year-setup',
    title: 'Start strong in CSE',
    steps: [
      {
        id: 'cs1',
        type: 'key_step',
        title: 'Meet your CSE advisor',
        details: `Book time with **CSE undergraduate advising** before you register. Bring your transfer or AP/IB/CLEP credit, your ALEKS result, and any questions about concentrations. For college-wide questions use the College of Engineering advising office.`,
        links: [
          { label: 'CSE undergraduate advising', url: 'https://www.lsu.edu/eng/cse/students/undergraduate_advising.php' },
          { label: 'Engineering advising', url: 'https://www.lsu.edu/eng/current/advising/index.php' },
        ],
      },
      {
        id: 'cs2',
        type: 'key_step',
        title: 'Plan semester 1 with the flowchart',
        details: `Open the flowchart for your concentration and lay out your first semester. The degree starts with **CSC 1350**, a calculus course (**MATH 1550 or 1551**) if you are placed into it, and **ENGL 1001**. Confirm your exact schedule with your advisor, because your transfer credit and placement change it.`,
        links: [FLOWCHARTS, CATALOG],
      },
      {
        id: 'cs3',
        type: 'recommended',
        title: 'Join a CSE club',
        details: `Student organizations are where many students find study groups, hackathons, projects and internship leads. The CSE department lists its clubs and organizations.`,
        links: [{ label: 'Clubs and organizations', url: 'https://www.lsu.edu/eng/cse/students/clubsandorganizations.php' }],
      },
      {
        id: 'cs4',
        type: 'recommended',
        title: 'Plan internships and co-ops',
        details: `Start early. The College of Engineering runs internship and co-op programs and career services, and the department shows where CSE students have worked.`,
        links: [
          { label: 'Engineering internships and co-ops', url: 'https://www.lsu.edu/eng/current/internships/index.php' },
          { label: 'Career services', url: 'https://www.lsu.edu/eng/current/resources/career-services.php' },
          { label: 'Where students work', url: 'https://www.lsu.edu/eng/cse/industry/wherestudentswork.php' },
        ],
      },
      {
        id: 'cs5',
        type: 'anytime',
        title: 'Use the CSE student wiki',
        details: `The department's student wiki collects practical tips for CSE students. Browse it any time.`,
        links: [{ label: 'CSE student wiki', url: 'https://wiki.cse.lsu.edu' }],
      },
    ],
  },
]
