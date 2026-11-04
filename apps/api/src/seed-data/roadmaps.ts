import type { RouteEntry, Step } from './kit.js'

export type RoadmapSpec = {
  slug: string
  title: string
  degree: string
  degreeLevel: string
  label: string
  route: RouteEntry[]
}

const MAJOR = { label: 'BS in Computer Science & Engineering', url: 'https://www.lsu.edu/eng/cse/programs/undergraduate_program/undergraduate_major.php' }
const CONTACT = { label: 'Contact Undergraduate Admissions', url: 'https://www.lsu.edu/admissions/connect/contact.php' }
const FAFSA_LINKS = [
  { label: 'Apply for aid (FAFSA)', url: 'https://studentaid.gov/h/apply-for-aid/fafsa' },
  { label: 'LSU financial aid', url: 'https://www.lsu.edu/financialaid/index.php' },
]

const learnAboutCse = (id: string): Step => ({
  id,
  type: 'key_step',
  title: 'Learn about the CSE degree',
  details: `LSU's **BS in Computer Science & Engineering** (CSE) is offered by the College of Engineering. It combines theory (abstraction, complexity analysis) with practice (building and maintaining software systems).

Start by reading the degree requirements and concentrations beside this step, so you know what the four years look like before you apply. The department also offers a **BS in Artificial Intelligence**, an undergraduate **minor** and **dual enrollment** for high school students. Make sure CSE is the degree you want, not one of those.

LSU's CSE pages do not list a separate GPA or math requirement for entering the major, so the university admission rules in this roadmap are the ones that count.`,
  links: [
    MAJOR,
    { label: 'BS in Artificial Intelligence', url: 'https://www.lsu.edu/eng/cse/programs/undergraduate_program/ai_major.php' },
    { label: 'Undergraduate minor in CSE', url: 'https://www.lsu.edu/eng/cse/programs/undergraduate_program/undergraduate_minor.php' },
    { label: 'LSU majors and programs', url: 'https://www.lsu.edu/majors/index.php' },
  ],
})

const planToPay = (id: string, fafsaId: string): RouteEntry => ({
  step: {
    id,
    type: 'key_step',
    title: 'Plan how to pay',
    details: `Work out what LSU will cost and which aid you can get **before** you accept your offer.

- Look at tuition, the net price calculator and scholarships in the block beside this step.
- If you are a U.S. citizen or eligible non-citizen, also file the **FAFSA**. LSU's school code is **002010**. The form for the 2027-2028 year opens **October 1**, so file soon after.
- **International students** cannot file the FAFSA unless they are eligible non-citizens. Use LSU scholarships and your own funding plan, and see the funds step in the international block.`,
    links: FAFSA_LINKS,
  },
  stage: undefined,
  hang: [
    { block: 'pay-for-lsu' },
    {
      id: fafsaId,
      type: 'recommended',
      title: 'File the FAFSA',
      appliesTo: 'U.S. citizens and eligible non-citizens. International students generally do not qualify.',
      details: `The **Free Application for Federal Student Aid** decides your federal grants, loans and work-study. Use LSU's school code **002010**. The 2027-2028 form opens on **October 1**. File as soon after it opens as you can, because some aid is limited.

Check eligibility for non-U.S. citizens on the Federal Student Aid site before you decide whether to file.`,
      links: [...FAFSA_LINKS, { label: 'Who can get federal aid (non-citizens)', url: 'https://studentaid.gov/understand-aid/eligibility/requirements/non-us-citizens' }],
    },
  ],
})

const INTL_NOTE = (id: string, which: 'freshman' | 'transfer'): Step => ({
  id,
  type: 'callout',
  title: 'International applicants',
  details: `If you are not a U.S. citizen or permanent resident and will need a student visa, also follow the **International** blocks next to this step: the ${which} rules, fee and transcripts, and English proficiency. Domestic applicants can skip them.

International applicants still apply through the same Common App. What changes is the eligibility rules, how you send transcripts and pay, and the earlier deadlines.`,
  links: [{ label: 'LSU international application page', url: 'https://www.lsu.edu/admissions/apply/international.php' }],
})

export const ROADMAPS: RoadmapSpec[] = [
  {
    slug: 'computer-science-engineering-bachelors-freshman',
    title: 'Computer Science & Engineering roadmap: first-year students',
    degree: "Bachelor's (freshman)",
    degreeLevel: 'bachelors_freshman',
    label: 'Seeded from the LSU freshman, international and CSE pages',
    route: [
      { step: learnAboutCse('f1'), stage: 'Explore', hang: [{ block: 'cse-degree-overview' }, { block: 'cse-concentrations' }] },
      {
        step: {
          id: 'f2',
          type: 'key_step',
          title: 'Build your math and coding base',
          details: `CSE starts with **programming** and **calculus**. You do not need to arrive as a programmer, but being comfortable with algebra and having written some code makes the first year easier.

- Make sure your math is ready for **MATH 1550 (Calculus I)**. LSU places you with the ALEKS test, not your grades alone.
- Try a free intro course in programming. It also gives you something concrete to write about in your application.`,
          links: [{ label: 'Math placement (ALEKS)', url: 'https://www.math.lsu.edu/node/1797' }],
        },
        hang: [
          { block: 'math-placement-aleks' },
          {
            id: 'f2a',
            type: 'recommended',
            title: 'Try a free intro to programming',
            details: `**CS50x** from Harvard and **CS50P** (Python) are free and beginner-friendly. Finishing one, or even the first few weeks, shows genuine interest and gives you a project to describe in your personal statement.`,
            links: [
              { label: 'CS50x: Introduction to Computer Science', url: 'https://cs50.harvard.edu/x/' },
              { label: 'CS50P: Programming with Python', url: 'https://cs50.harvard.edu/python/' },
            ],
          },
          {
            id: 'f2b',
            type: 'anytime',
            title: 'Visit campus',
            details: `Plan a visit or take the virtual tour to see LSU and the College of Engineering. Tours and group visits are booked on the LSU visit page.`,
            links: [{ label: 'Plan a visit', url: 'https://www.lsu.edu/admissions/visit/index.php' }],
          },
        ],
      },
      {
        step: {
          id: 'f3',
          type: 'key_step',
          title: 'Prepare your application materials',
          details: `Before you submit, line up the materials LSU and your scholarships may ask for.

- **Test scores:** required if your cumulative **weighted GPA is below 3.5**; optional at 3.5 or higher.
- **Personal statement:** read what the Common App, LSU and each scholarship ask for, then write one strong core essay.
- **Recommendation letters:** only if an application you are using asks for them.

Give yourself at least **two months** before the Dec 1 priority deadline.`,
          links: [{ label: 'LSU freshman application page', url: 'https://www.lsu.edu/admissions/apply/freshman.php' }],
        },
        stage: 'Prepare',
        hang: [{ block: 'prepare-act-sat' }, { block: 'write-personal-statement' }, { block: 'get-recommendation-letters' }],
      },
      {
        step: {
          id: 'f4',
          type: 'key_step',
          title: 'Apply on the Common App',
          details: `LSU accepts **only the Common Application** from first-year students. Submit by **Dec 1** for scholarship priority and by **Feb 1** at the latest.

Follow the **LSU freshman application** block for the steps, and apply to the **Ogden Honors College** at the same time if you are interested. International applicants also follow the three International blocks.`,
          links: [{ label: 'Common App login for LSU', url: 'https://apply.commonapp.org/login?ma=891&tref=3003' }, { label: 'LSU freshman application page', url: 'https://www.lsu.edu/admissions/apply/freshman.php' }],
        },
        stage: 'Apply',
        hang: [
          { block: 'lsu-freshman-application' },
          INTL_NOTE('f4n', 'freshman'),
          { block: 'lsu-international-freshman' },
          { block: 'lsu-international-documents' },
          { block: 'lsu-english-proficiency' },
          {
            id: 'f4h',
            type: 'optional',
            title: 'Apply to the Honors College',
            appliesTo: 'Students who want the Ogden Honors College.',
            details: `Your Common App also works as your **Ogden Honors College** application if you are interested. The Honors College has its own admission page with what it asks for, so read it before you submit.`,
            links: [{ label: 'Ogden Honors College admissions', url: 'https://www.lsu.edu/honors/student-info/ohc-admissions.php' }],
          },
        ],
      },
      {
        step: {
          id: 'f5',
          type: 'key_step',
          title: 'Track your application',
          details: `After you apply, sign in to the **LSU Admissions Portal**. It shows your application status, what LSU has received, and is where you reach STARS (to enter grades and scores).

LSU's freshman page does not publish a decision date. If a document is missing, send it and contact your admissions counselor.`,
          links: [{ label: 'LSU Admissions Portal', url: 'https://lsu.edu/portal' }, { label: 'Contact Undergraduate Admissions', url: 'https://www.lsu.edu/admissions/connect/contact.php' }],
        },
        stage: 'After you apply',
      },
      planToPay('f6', 'f6a'),
      {
        step: {
          id: 'f7',
          type: 'key_step',
          title: 'Finish the admitted student checklist',
          details: `Once you are admitted, LSU gives you a checklist. **Pay the enrollment deposit first (by May 1)**; you cannot complete any other item before it.

Work through the freshman checklist and the immunization requirement next to this step. International students also do the funds, I-20 and visa steps.`,
          links: [{ label: 'Admitted freshman checklist', url: 'https://www.lsu.edu/admissions/admitted/freshman.php' }],
        },
        stage: 'Enroll',
        hang: [{ block: 'lsu-freshman-enrollment' }, { block: 'lsu-immunization' }, { block: 'lsu-international-enrollment' }],
      },
      {
        step: {
          id: 'f8',
          type: 'key_step',
          title: 'Plan your first semester',
          details: `After orientation, meet your advisor and register. Your first semester usually combines a programming course, calculus and English, but the right mix depends on your placement and credit.`,
          links: [{ label: 'Flowcharts', url: 'https://www.lsu.edu/eng/current/resources/flowcharts.php' }],
        },
        hang: [{ block: 'cse-first-year-setup' }],
      },
      {
        step: {
          id: 'f9',
          type: 'milestone',
          title: 'First day as a CSE student',
          details: `You are enrolled in the BS in Computer Science & Engineering at LSU. Keep your advisor's contact, check your flowchart each semester, and start looking for an internship early.`,
          links: [MAJOR],
        },
      },
    ],
  },
  {
    slug: 'computer-science-engineering-bachelors-transfer',
    title: 'Computer Science & Engineering roadmap: transfer students',
    degree: "Bachelor's (transfer)",
    degreeLevel: 'bachelors_transfer',
    label: 'Seeded from the LSU transfer, international and CSE pages',
    route: [
      { step: learnAboutCse('t1'), stage: 'Explore', hang: [{ block: 'cse-degree-overview' }, { block: 'cse-concentrations' }] },
      {
        step: {
          id: 't2',
          type: 'key_step',
          title: 'Check College of Engineering rules',
          details: `Transfer admission has two layers: the **university rules** (30 hours, 2.5 GPA, C in English and math) and the rules of the **senior college** you are entering. CSE is in the College of Engineering, which asks for:

- **24 hours** of credit at the 1000 level or higher.
- A **2.5 cumulative GPA**.
- A **C or better in MATH 1550**.

Contact the College of Engineering at **engr@lsu.edu** or **225-578-5731** if you are close to a cut-off. If you have more than 60 hours and do not meet your senior college's requirements, you may be eligible for the **University College Center for Advising & Counseling**.`,
          links: [
            { label: 'Transfer requirements by college', url: 'https://www.lsu.edu/admissions/apply/transfer.php' },
            { label: 'Senior colleges', url: 'https://www.lsu.edu/admissions/academics/senior-colleges.php' },
          ],
        },
        hang: [
          { block: 'check-how-credits-transfer' },
          {
            id: 't2a',
            type: 'callout',
            title: 'Need MATH 1550 with a C',
            details: `Engineering asks for a **C or better in MATH 1550**. If you have not finished calculus, plan to take it before you transfer, or check whether AP, IB or CLEP credit counts. The ALEKS placement test is for students who have not yet taken it.`,
            links: [{ label: 'Math placement and credit', url: 'https://www.math.lsu.edu/node/1619' }],
          },
          { block: 'math-placement-aleks' },
        ],
      },
      {
        step: {
          id: 't3',
          type: 'key_step',
          title: 'Prepare your application',
          details: `Transfer applicants do **not** need ACT or SAT scores, though you may send them. Focus on your college record.

- Request **official transcripts** from every college you attended.
- Decide whether you need a personal statement for scholarships or other applications.
- Check your GPA the way LSU counts it, since it can differ from your transcript.`,
          links: [{ label: 'LSU transfer application page', url: 'https://www.lsu.edu/admissions/apply/transfer.php' }],
        },
        stage: 'Prepare',
        hang: [{ block: 'write-personal-statement' }],
      },
      {
        step: {
          id: 't4',
          type: 'key_step',
          title: 'Apply on the transfer Common App',
          details: `Apply through the **Common App as a transfer student**, which is also your LSU merit scholarship application. The transfer page does not list a deadline, so confirm the date for your term with Undergraduate Admissions.

International applicants also follow the three International blocks, because international transfer rules differ (a 3.0 average on international credit, different rules if you have under 30 hours).`,
          links: [{ label: 'Transfer Common App login', url: 'https://apply.transfer.commonapp.org/applicant-ux/#/login' }, CONTACT],
        },
        stage: 'Apply',
        hang: [
          { block: 'lsu-transfer-application' },
          INTL_NOTE('t4n', 'transfer'),
          { block: 'lsu-international-transfer' },
          { block: 'lsu-international-documents' },
          { block: 'lsu-english-proficiency' },
        ],
      },
      {
        step: {
          id: 't5',
          type: 'key_step',
          title: 'Track your decision',
          details: `Sign in to the **LSU Admissions Portal** to see what LSU has received and what is missing. The admission decision considers your likelihood of success: college GPA, course pattern and quality, grade trend, goals and circumstances.

If you cannot send final records in time, you may get **provisional admission** (see the application block).`,
          links: [{ label: 'LSU Admissions Portal', url: 'https://lsu.edu/portal' }],
        },
        stage: 'After you apply',
      },
      planToPay('t6', 't6a'),
      {
        step: {
          id: 't7',
          type: 'key_step',
          title: 'Finish the admitted transfer checklist',
          details: `Pay the enrollment deposit first (the **fall deadline is July 15**), then work through the transfer checklist and immunization requirement. International students also complete funds, I-20 and visa steps.`,
          links: [{ label: 'Admitted transfer checklist', url: 'https://www.lsu.edu/admissions/admitted/transfer.php' }],
        },
        stage: 'Enroll',
        hang: [{ block: 'lsu-transfer-enrollment' }, { block: 'lsu-immunization' }, { block: 'lsu-international-enrollment' }],
      },
      {
        step: {
          id: 't8',
          type: 'key_step',
          title: 'Plan your CSE degree with an advisor',
          details: `Meet your advisor to map your transfer credit onto the CSE flowchart, then register for classes. Credit that transfers does not always count toward CSE, so ask which of your courses fill core, math, science and elective slots.`,
          links: [{ label: 'CSE undergraduate advising', url: 'https://www.lsu.edu/eng/cse/students/undergraduate_advising.php' }],
        },
        hang: [{ block: 'cse-first-year-setup' }],
      },
      {
        step: {
          id: 't9',
          type: 'milestone',
          title: 'First day as an LSU CSE student',
          details: `You are enrolled in the BS in Computer Science & Engineering at LSU. Keep your transcripts handy, check your degree plan each semester, and ask about internships early because you have fewer semesters to use them.`,
          links: [MAJOR],
        },
      },
    ],
  },
  {
    slug: 'computer-science-engineering-bachelors-reentry',
    title: 'Computer Science & Engineering roadmap: re-entry students',
    degree: "Bachelor's (re-entry)",
    degreeLevel: 'bachelors_reentry',
    label: 'Seeded from the LSU re-entry and CSE pages',
    route: [
      { step: learnAboutCse('r1'), stage: 'Explore', hang: [{ block: 'cse-degree-overview' }, { block: 'cse-concentrations' }] },
      {
        step: {
          id: 'r2',
          type: 'key_step',
          title: 'Check your standing and college rules',
          details: `Re-entry students need a **2.0 GPA on LSU coursework**, must meet the requirements of their **senior college**, and need a **2.5 cumulative GPA** if they tried 30 or more hours elsewhere.

Look at your LSU record first. If your GPA is close to the cut-off, talk to the College of Engineering before you apply: **engr@lsu.edu** or **225-578-5731**. The degree requirements may also have changed since you left, so check your plan against the current catalog.`,
          links: [
            { label: 'LSU re-entry application page', url: 'https://www.lsu.edu/admissions/apply/reentry.php' },
            { label: 'LSU course catalog', url: 'https://www.lsu.edu/academics/catalogs.php' },
          ],
        },
        hang: [{ block: 'check-how-credits-transfer' }],
      },
      {
        step: {
          id: 'r3',
          type: 'key_step',
          title: 'Apply for re-entry',
          details: `Re-entry students use the LSU online application and choose **Re-Entry** (not the Common App). Pay the **$50** fee and send transcripts from every school you attended since LSU.

The re-entry page does not list deadlines, so call Undergraduate Admissions at **225-578-1175** to confirm the date for your term.`,
          links: [{ label: 'LSU re-entry application', url: 'https://admissions.lsu.edu/apply/?sr=8d9b553f-5d8b-4e65-ad38-c18d019b221d' }, CONTACT],
        },
        stage: 'Apply',
        hang: [{ block: 'lsu-reentry-application' }],
      },
      planToPay('r4', 'r4a'),
      {
        step: {
          id: 'r5',
          type: 'key_step',
          title: 'Meet your advisor and register',
          details: `Once readmitted, meet your advisor to update your degree plan. Bring your old LSU record and any new transcripts. If it has been years since your last math or programming class, ask whether to retake the placement test or refresh prerequisites before you register.`,
          links: [{ label: 'CSE undergraduate advising', url: 'https://www.lsu.edu/eng/cse/students/undergraduate_advising.php' }],
        },
        stage: 'Return to class',
        hang: [{ block: 'math-placement-aleks' }, { block: 'cse-first-year-setup' }],
      },
      {
        step: {
          id: 'r6',
          type: 'milestone',
          title: 'Back in class at LSU',
          details: `You are readmitted and registered in the BS in Computer Science & Engineering. Review your degree plan with your advisor every semester so you finish on time.`,
          links: [MAJOR],
        },
      },
    ],
  },
]
