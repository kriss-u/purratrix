import type { BlockSpec } from './blocks-admission.js'

const PORTAL = { label: 'LSU Admissions Portal', url: 'https://lsu.edu/portal' }
const ORIENTATION = { label: 'Bengal Bound Orientation', url: 'https://www.lsu.edu/retention/orientation/index.php' }
const HOUSING = { label: 'Admitted student housing', url: 'https://www.lsu.edu/housing/apply/admitted.php' }
const FRESHMAN_CHECKLIST = { label: 'Admitted freshman checklist', url: 'https://www.lsu.edu/admissions/admitted/freshman.php' }
const TRANSFER_CHECKLIST = { label: 'Admitted transfer checklist', url: 'https://www.lsu.edu/admissions/admitted/transfer.php' }
const PAY_PLANS = { label: 'Payment plans', url: 'https://www.lsu.edu/administration/ofa/oas/bur/students/paymentplans.php' }

/** Enrollment checklists, the immunization requirement, and the "know-how" blocks that LSU's own pages do not spell out. */
export const GENERAL_BLOCKS: BlockSpec[] = [
  {
    slug: 'lsu-freshman-enrollment',
    title: 'Admitted freshman checklist',
    steps: [
      {
        id: 'fe1',
        type: 'key_step',
        title: 'Pay the enrollment deposit by May 1',
        details: `Accept your offer and submit the **enrollment deposit** in the LSU Admissions Portal. The deadline is **May 1**. The deposit is **non-refundable**, and you **must pay it before you can complete any other checklist item**.

The LSU page does not state the amount, so check it in your portal before you pay.`,
        links: [PORTAL, FRESHMAN_CHECKLIST],
      },
      {
        id: 'fe2',
        type: 'key_step',
        title: 'Verify your identity',
        details: `For 2027 entry terms you must verify your identity before you can **apply for housing, register for courses, or receive financial aid**.

In your Admissions Portal you open a secure link and upload your ID documents, enter your government ID number (or SSN), and take a selfie.`,
        links: [FRESHMAN_CHECKLIST],
      },
      {
        id: 'fe3',
        type: 'mandatory',
        title: 'Activate your myLSU account',
        details: `Activation opens in **late October**. LSU tells you by email and in your Admissions Portal when it is ready. Housing portal access opens within about 48 business hours after you activate.`,
        links: [FRESHMAN_CHECKLIST],
      },
      {
        id: 'fe4',
        type: 'key_step',
        title: 'Submit your housing agreement',
        details: `You must submit **either the Housing Agreement or a Housing Exemption**. The housing step opens in **December 2026** for the 2027 entry class. On-campus living is required for first-year students unless you get an exemption.`,
        links: [HOUSING],
      },
      {
        id: 'fe5',
        type: 'key_step',
        title: 'Register for Bengal Bound Orientation',
        details: `Orientation registration opens in **early spring**. It is **required** to receive your fall course schedule.

If you plan to take MATH 1550 in your first semester, take the math placement test **before** orientation.`,
        links: [ORIENTATION],
      },
      {
        id: 'fe6',
        type: 'mandatory',
        title: 'Verify self-reported test scores',
        details: `Scores you self-reported (ACT, AP, CLEP, IB, SAT) must be verified. Your counselor, ACT or College Board can send them, or you can email them to admissions@lsu.edu.`,
        links: [FRESHMAN_CHECKLIST],
      },
      {
        id: 'fe7',
        type: 'key_step',
        title: 'Send final transcripts (May to August)',
        details: `Your **final high school transcript must show your graduation date**. Dual-enrollment transcripts must be sent **by the college that granted the credit**, not by you.`,
        links: [FRESHMAN_CHECKLIST],
      },
      {
        id: 'fe8',
        type: 'mandatory',
        title: 'Pay your fee bill and register',
        details: `Fee bills are generated about **one month before the semester starts**. Pay and finish registration in Workday. If you need to spread the cost, see the payment plans.`,
        links: [PAY_PLANS],
      },
      {
        id: 'fe9',
        type: 'mandatory',
        title: 'Finish the Vector education modules',
        appliesTo: 'Students under 22.',
        details: `Complete both modules, **AlcoholEdu for College** and **Sexual Assault Prevention for Undergraduates**, and pass the post-test with **83% or higher** before the first day of classes. Questions: 225-578-5718 or healthpromotion@lsu.edu.`,
        links: [FRESHMAN_CHECKLIST],
      },
    ],
  },
  {
    slug: 'lsu-transfer-enrollment',
    title: 'Admitted transfer checklist',
    steps: [
      {
        id: 'te1',
        type: 'key_step',
        title: 'Pay the enrollment deposit',
        details: `Accept your offer and submit the deposit in your LSU Admissions Portal. The **fall deadline is July 15**. You must pay it **before you can complete any other checklist item**. The LSU page does not state the amount.

International transfer students: the international admitted page gives May 1 as the deposit date. Check your portal for the date that applies to you.`,
        links: [PORTAL, TRANSFER_CHECKLIST],
      },
      {
        id: 'te2',
        type: 'key_step',
        title: 'Verify your identity',
        details: `Complete the secure identity check with your Admissions Portal login: upload a **photo ID** (driver's license, ID or passport), enter part of your **government ID number** (such as the last 4 digits of your SSN), and take a selfie.

No deadline is given, but **allow a few days for review**. Your myLSU account is not created until you pass.`,
        links: [TRANSFER_CHECKLIST],
      },
      {
        id: 'te3',
        type: 'key_step',
        title: 'Register for Bengal Bound Orientation',
        details: `Orientation is **required for all degree-seeking transfer students**. Register in the Admissions Portal. You must register **before you can schedule classes**.`,
        links: [ORIENTATION],
      },
      {
        id: 'te4',
        type: 'key_step',
        title: 'Get advised and schedule classes',
        details: `Contact the academic advisor in your admitted senior college (for CSE, the College of Engineering) to talk through your degree plan and **how your transfer coursework counts**. Your scheduling hold is removed within **48 business hours** after you register for orientation.`,
        links: [{ label: 'Academic advisors', url: 'https://www.lsu.edu/admissions/academics/academic-advisors.php' }],
      },
      {
        id: 'te5',
        type: 'mandatory',
        title: 'Activate your myLSU account',
        details: `Activation begins in **early November**. An activation email goes to the address on your Common App. Password help is available through LSU's GROK article.`,
        links: [{ label: 'Password help', url: 'https://grok.lsu.edu/article.aspx?articleid=14285' }],
      },
      {
        id: 'te6',
        type: 'key_step',
        title: 'Send final transcripts',
        details: `Ask each college's registrar to send **final official transcripts directly to LSU**. If they need an email address, use admissions@lsu.edu. Your Admissions Portal shows which transcripts are still missing.`,
        links: [TRANSFER_CHECKLIST],
      },
      {
        id: 'te7',
        type: 'mandatory',
        title: 'Pay your fee bill and register',
        details: `Fee bills are generated about **one month before your semester starts**. Pay and finish registration in Workday.`,
        links: [PAY_PLANS],
      },
      {
        id: 'te8',
        type: 'optional',
        title: 'Apply for housing',
        details: `The transfer checklist has no housing step, but LSU has a page for admitted students who want to live on campus.`,
        links: [HOUSING],
      },
    ],
  },
  {
    slug: 'lsu-immunization',
    title: 'Immunization requirement',
    steps: [
      {
        id: 'im1',
        type: 'key_step',
        title: 'Know what Louisiana requires',
        details: `Louisiana law requires immunization against **measles, mumps, rubella, and tetanus-diphtheria**. LSU also requires a **tuberculosis (TB) questionnaire** for all first-time students.`,
        links: [{ label: 'LSU immunizations', url: 'https://www.lsu.edu/shc/medical-services/immunizations.php' }],
      },
      {
        id: 'im2',
        type: 'mandatory',
        title: 'Louisiana residents: use the portal',
        cond: 'If you live in Louisiana',
        details: `LSU gets your immunization records automatically. You only need to complete the **TB questionnaire** in the Patient Portal.`,
        links: [{ label: 'Patient Portal', url: 'https://lsu.medicatconnect.com/home.aspx' }],
      },
      {
        id: 'im3',
        type: 'mandatory',
        title: 'Others: have a provider sign the form',
        cond: 'If you live outside Louisiana',
        details: `A physician or healthcare provider must complete the **Proof of Immunization Compliance form**. Upload it through the Patient Portal. **No other attachments are accepted.** Also complete the TB questionnaire.`,
        links: [{ label: 'Proof of immunization form', url: 'https://www.lsu.edu/shc/medical-services/immunizations.php' }, { label: 'Patient Portal', url: 'https://lsu.medicatconnect.com/home.aspx' }],
      },
      {
        id: 'im4',
        type: 'optional',
        title: 'Need an exemption or help?',
        details: `The exemption form is on the immunizations page. Questions go to the **Immunization Desk at 225-578-0593**.`,
        links: [{ label: 'LSU immunizations', url: 'https://www.lsu.edu/shc/medical-services/immunizations.php' }],
      },
    ],
  },
  {
    slug: 'write-personal-statement',
    title: 'Write your personal statement',
    steps: [
      {
        id: 'ps1',
        type: 'key_step',
        title: 'Find out what each application asks',
        details: `A **personal statement** is a short essay about you and why you want this degree. Some programs call it a statement of purpose or a "why this major" essay.

Before you write, check **exactly what each application wants**: the Common App essay, any LSU or Honors College questions, and each scholarship's essay. LSU's freshman page does not say a separate essay is required for admission, so read the LSU tab in your Common App and the Ogden Honors College and scholarship pages to see what applies to you.

Write one strong core essay first. You can adapt it later.`,
        links: [
          { label: 'Ogden Honors College admissions', url: 'https://www.lsu.edu/honors/student-info/ohc-admissions.php' },
          { label: 'LSU scholarships', url: 'https://www.lsu.edu/financialaid/scholarships/index.php' },
        ],
      },
      {
        id: 'ps2',
        type: 'mandatory',
        title: 'Pick a prompt (Common App)',
        details: `The Common App gives a list of essay prompts. Your essay must be **250 to 650 words**. Read all the prompts, then choose the one where you have the **most specific story to tell**, not the one that sounds most impressive. If none fits, the "topic of your choice" prompt is always allowed.`,
        links: [{ label: 'Common App essay prompts', url: 'https://www.commonapp.org/apply/essay-prompts' }],
      },
      {
        id: 'ps3',
        type: 'mandatory',
        title: 'Brainstorm before you write',
        details: `Do not worry about grammar yet. Write down:

- Problems you have worked on, even small ones: a bug you chased, a school project, a game you modded, something you built or repaired.
- Moments you changed your mind, failed, or helped someone.
- What other people say you are good at, with examples.

Pick one concrete moment you can describe in detail.`,
        links: [
          { label: 'Purdue OWL: brainstorming a personal statement', url: 'https://owl.purdue.edu/owl/job_search_writing/preparing_an_application/writing_the_personal_statement/personal_statement_brainstorming.html' },
          { label: 'Purdue OWL: writing the personal statement', url: 'https://owl.purdue.edu/owl/job_search_writing/preparing_an_application/writing_the_personal_statement/index.html' },
        ],
      },
      {
        id: 'ps4',
        type: 'recommended',
        title: 'Draft it as a problem you solved',
        details: `For computer science and engineering, a clear structure is a **problem statement**:

1. **The problem.** What was wrong or missing? Be specific (a number, a place, a person).
2. **What you did.** Your approach, what you tried first, what failed.
3. **What you learned.** About the problem and about yourself.
4. **Why this degree.** How this led you to computer science and engineering and what you want to build next.

Show it with scenes and details. Avoid lists of awards (your activities list already has those) and avoid opening with a dictionary definition or "since I was a child".`,
        links: [{ label: 'BigFuture: the application process', url: 'https://bigfuture.collegeboard.org/plan-for-college/apply-to-college/application-process' }],
      },
      {
        id: 'ps5',
        type: 'mandatory',
        title: 'Revise and get feedback',
        details: `- Put it away for a day, then read it **out loud**. Cut anything you would not say.
- Ask one teacher or counselor who knows you, and one person who does not, what they remember after reading it. If they do not remember your main point, rewrite it.
- Keep the essay your own voice. Admissions staff can tell when a parent or an AI tool wrote it, and some applications ask you to confirm it is your own work.
- Check the word limit.`,
        links: [{ label: 'Purdue OWL: writing resources', url: 'https://owl.purdue.edu/owl/general_writing/index.html' }],
      },
      {
        id: 'ps6',
        type: 'mandatory',
        title: 'Proofread and submit',
        details: `Check spelling (especially names and course titles), tense and punctuation. Paste it into the application as plain text and preview it, because formatting can shift. Do not reuse another school's name by mistake if you adapted the essay.`,
        links: [],
      },
    ],
  },
  {
    slug: 'get-recommendation-letters',
    title: 'Get letters of recommendation',
    steps: [
      {
        id: 'rl1',
        type: 'key_step',
        title: 'Check who must write for you',
        details: `Many Common App colleges ask for **two teacher recommendations and one school counselor recommendation**, but each college decides. LSU's freshman and transfer pages do not list required recommendations. Check the LSU tab in your Common App and any scholarship or Honors College application you plan to use.

Only ask for letters that someone actually requires. Do not ask "just in case".`,
        links: [{ label: 'Common App: first-year students', url: 'https://www.commonapp.org/apply/first-year-students' }],
      },
      {
        id: 'rl2',
        type: 'mandatory',
        title: 'Ask in person, at least a month early',
        details: `Ask a teacher who knows you well and taught you in a subject related to your major, such as **math, science or computer science**. Ask in person, at least **4 to 6 weeks before your earliest deadline**, and ask whether they can write you a **strong** letter. Let them say no.`,
        links: [{ label: 'BigFuture: how to get a great letter', url: 'https://bigfuture.collegeboard.org/plan-for-college/apply-to-college/application-process/how-to-get-a-great-letter-of-recommendation' }],
      },
      {
        id: 'rl3',
        type: 'mandatory',
        title: 'Give them a summary of you',
        details: `Hand over a one-page summary: the classes you took with them, a project or moment you are proud of, your activities, why you want computer science and engineering, and every deadline. Make their job easy.`,
        links: [],
      },
      {
        id: 'rl4',
        type: 'mandatory',
        title: 'Invite them in the Common App',
        details: `Only after they agree:

1. Complete the **Education** section.
2. Sign the **FERPA release** (waive your right to read the letter).
3. Add their email under **Recommenders and FERPA**, and assign them to LSU if the application asks.

The Common App then sends them a request. Your counselor's letter is usually requested through the same page.`,
        links: [{ label: 'Common App: first-year students', url: 'https://www.commonapp.org/apply/first-year-students' }],
      },
      {
        id: 'rl5',
        type: 'mandatory',
        title: 'Follow up and say thanks',
        details: `A week or two before the deadline, send a polite reminder if your recommender has not submitted. After they finish, send a thank-you note and tell them where you enrolled.`,
        links: [],
      },
    ],
  },
  {
    slug: 'prepare-act-sat',
    title: 'Prepare for the ACT or SAT',
    steps: [
      {
        id: 'ts1',
        type: 'key_step',
        title: 'Decide if you need a score',
        details: `For **U.S. freshman applicants**, scores are **required below a 3.5 weighted GPA** and **optional at 3.5 or higher**. For **international applicants**, scores are **strongly encouraged**. Transfer applicants do not need them.

Check your weighted GPA first, then plan your test dates around your application deadline (Dec 1 for scholarship priority).`,
        links: [{ label: 'LSU test-optional FAQ', url: 'https://www.lsu.edu/admissions/apply/test-optional-faq.php' }],
      },
      {
        id: 'ts2',
        type: 'alternative',
        title: 'Choose the ACT or the SAT',
        details: `LSU accepts both and uses your **highest score**, and considers superscores. Take a free practice test of each and choose the one where you score higher, or the one that fits your test dates.`,
        links: [{ label: 'ACT', url: 'https://www.act.org/' }, { label: 'SAT (College Board)', url: 'https://satsuite.collegeboard.org/' }],
      },
      {
        id: 'ts3',
        type: 'mandatory',
        title: 'Study with free practice',
        details: `Take a full practice test under timed conditions, find your weak areas, then practice those. Khan Academy offers free SAT practice. For the ACT, use the official practice materials on the ACT site. Math carries extra weight for a computer science application, so make sure your algebra and functions are strong.`,
        links: [{ label: 'Khan Academy: SAT prep', url: 'https://www.khanacademy.org/test-prep/sat' }, { label: 'ACT', url: 'https://www.act.org/' }],
      },
      {
        id: 'ts4',
        type: 'mandatory',
        title: 'Register and test',
        details: `Register on the ACT or College Board site, pick a date at least a few weeks before your deadline so you can retake if needed, and request accommodations early if you need them.`,
        links: [{ label: 'ACT', url: 'https://www.act.org/' }, { label: 'SAT (College Board)', url: 'https://satsuite.collegeboard.org/' }],
      },
      {
        id: 'ts5',
        type: 'key_step',
        title: 'Send scores to LSU',
        details: `Self-report in **STARS** or on the **Common App**, or have the testing company send them: **ACT code 1590**, **SAT code 6373**. You can also email a screenshot of your score portal showing your full name, the test date and all scores to admissions@lsu.edu.`,
        links: [{ label: 'LSU freshman application page', url: 'https://www.lsu.edu/admissions/apply/freshman.php' }],
      },
    ],
  },
  {
    slug: 'math-placement-aleks',
    title: 'Math placement (ALEKS)',
    steps: [
      {
        id: 'mp1',
        type: 'key_step',
        title: 'Know your CSE math path',
        details: `The CSE degree needs **17 credits of math**: MATH 1550 or 1551 (Calculus I, 5 credits), MATH 1552 (Calculus II, 5), MATH 2090 (Differential Equations and Linear Algebra, 4) and IE 3302 (Engineering Statistics, 3).

You start calculus right away, so being ready for **MATH 1550 in your first semester** keeps the four-year plan on track.`,
        links: [{ label: 'CSE major requirements', url: 'https://www.lsu.edu/eng/cse/programs/undergraduate_program/undergraduate_major.php' }],
      },
      {
        id: 'mp2',
        type: 'key_step',
        title: 'Take the ALEKS placement test',
        details: `An appropriate **ALEKS PPL score is the only prerequisite** for MATH 1510, 1530, 1550 and 1551. Prior coursework and a high ACT score are **not enough**.

| Course | ALEKS PPL needed |
| --- | --- |
| MATH 1550 (Calculus I) | **61 or higher** |
| MATH 1551 (Honors Calculus I) | **76 or higher** |
| MATH 1552 (Calculus II) | **81 or higher** |

- Register through **myLSU** (Student Services tab), not directly on the ALEKS site, or LSU will not get your score.
- The fee is **$25**, paid by card to ALEKS. For incoming Class of 2028 students, the Bengal Bound Orientation fee covers it.
- You need a webcam, microphone, photo ID and a private space for the online proctoring.
- Test **before orientation** if you can. You may take it up to **5 times within 12 months**, and LSU uses your highest score.`,
        links: [
          { label: 'How and when to take ALEKS PPL', url: 'https://www.math.lsu.edu/node/1797' },
          { label: 'Math placement and credit', url: 'https://www.math.lsu.edu/node/1619' },
        ],
      },
      {
        id: 'mp3',
        type: 'mandatory',
        title: 'Or skip it with credit',
        cond: 'If you have AP, IB or CLEP credit',
        details: `AP, IB and CLEP credit for MATH 1530 and 1550 **does not need an ALEKS score**. For example, AP Calculus AB with a 4 or higher, IB Math with a 5, or a CLEP Calculus score of 56 or higher each earn credit for MATH 1550. LSU also offers its own Calculus I exam. Check the credit table before you decide.`,
        links: [{ label: 'Math placement and credit', url: 'https://www.math.lsu.edu/node/1619' }],
      },
      {
        id: 'mp4',
        type: 'recommended',
        title: 'Use the ALEKS Learning Module',
        details: `If your score is too low, the ALEKS **Learning Module** gives you 12 months of practice. You must complete at least **3 hours** of it before each retake. Progress checks are unlimited and are not reported to LSU, so use them freely.`,
        links: [{ label: 'How and when to take ALEKS PPL', url: 'https://www.math.lsu.edu/node/1797' }],
      },
    ],
  },
  {
    slug: 'check-how-credits-transfer',
    title: 'Check how your credits transfer',
    steps: [
      {
        id: 'cr1',
        type: 'key_step',
        title: 'Look up your courses in the Tiger Transfer Tables',
        details: `The **Tiger Transfer Tables** show how courses from other colleges map to LSU courses. Search for each school you attended and write down which of your courses already match CSE requirements, such as English, math, science and general education.`,
        links: [{ label: 'Tiger Transfer Tables', url: 'https://www.lsu.edu/admissions/academics/tiger-transfer-tables.php' }],
      },
      {
        id: 'cr2',
        type: 'mandatory',
        title: 'Read how credits transfer',
        details: `**How Credits Transfer** explains LSU's rules for what counts, what does not, and how grades are handled. Courses not in the tables are evaluated after you apply.`,
        links: [{ label: 'How credits transfer', url: 'https://www.lsu.edu/admissions/apply/how-credits-transfer.php' }, { label: 'Options to transfer', url: 'https://www.lsu.edu/admissions/apply/options-to-transfer.php' }],
      },
      {
        id: 'cr3',
        type: 'mandatory',
        title: 'Count exam credit too',
        details: `AP, IB, CLEP and LSU credit exams can fill requirements such as calculus. Check the early credit page before you retake a course you may already have credit for.`,
        links: [{ label: 'Early credit', url: 'https://www.lsu.edu/admissions/academics/early-credit.php' }],
      },
      {
        id: 'cr4',
        type: 'recommended',
        title: 'Compare with the CSE degree plan',
        details: `Put your list next to the CSE core, math and science requirements. Bring it to your advisor so they can confirm what applies to your degree. Credit that transfers to LSU may still not count toward CSE.`,
        links: [{ label: 'BS in Computer Science & Engineering', url: 'https://www.lsu.edu/eng/cse/programs/undergraduate_program/undergraduate_major.php' }],
      },
    ],
  },
  {
    slug: 'pay-for-lsu',
    title: 'Costs, aid and scholarships',
    steps: [
      {
        id: 'pf1',
        type: 'key_step',
        title: 'See what LSU will cost you',
        details: `Look at current **tuition and fees**, then use the **Net Price Calculator** to estimate what you would pay after aid. Your residency changes your tuition, so check it too.`,
        links: [
          { label: 'Tuition and fees', url: 'https://www.lsu.edu/financialaid/cost/index.php' },
          { label: 'Net price calculator', url: 'https://www.lsu.edu/financialaid/cost/net_price_calculator.php' },
          { label: 'Residency', url: 'https://www.lsu.edu/admissions/cost-aid/residency.php' },
        ],
      },
      {
        id: 'pf2',
        type: 'key_step',
        title: 'Look for LSU scholarships',
        details: `LSU **merit scholarships are awarded through the Common App**, so there is usually no separate application. Submit early (December 1 is the priority date for freshmen). Browse the scholarship pages for other awards and their deadlines.

If you live in a state that takes part in the **Academic Common Market**, you may pay in-state tuition for programs your state does not offer.`,
        links: [
          { label: 'LSU scholarships', url: 'https://www.lsu.edu/financialaid/scholarships/index.php' },
          { label: 'Academic Common Market', url: 'https://www.lsu.edu/financialaid/scholarships/academic-common-market.php' },
        ],
      },
      {
        id: 'pf3',
        type: 'recommended',
        title: 'Check CSE department support',
        details: `The CSE department lists its own financial support and scholarship information for students in the major.`,
        links: [{ label: 'CSE financial support', url: 'https://www.lsu.edu/eng/cse/students/financialsupport.php' }],
      },
    ],
  },
]
