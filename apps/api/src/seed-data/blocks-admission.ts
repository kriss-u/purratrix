import type { Step } from './kit.js'

/** Shared blocks for LSU admission. They hold LSU-wide rules that apply to every bachelor's program, so any program's roadmap can place them. */
export type BlockSpec = { slug: string; title: string; steps: Step[] }

const COMMON_APP = 'https://apply.commonapp.org/login?ma=891&tref=3003'
const COMMON_APP_TRANSFER = 'https://apply.transfer.commonapp.org/applicant-ux/#/login'
const FRESHMAN_PAGE = { label: 'LSU freshman application page', url: 'https://www.lsu.edu/admissions/apply/freshman.php' }
const TRANSFER_PAGE = { label: 'LSU transfer application page', url: 'https://www.lsu.edu/admissions/apply/transfer.php' }
const REENTRY_PAGE = { label: 'LSU re-entry application page', url: 'https://www.lsu.edu/admissions/apply/reentry.php' }
const INTL_PAGE = { label: 'LSU international application page', url: 'https://www.lsu.edu/admissions/apply/international.php' }
const CONTACT = { label: 'Contact Undergraduate Admissions', url: 'https://www.lsu.edu/admissions/connect/contact.php' }

export const ADMISSION_BLOCKS: BlockSpec[] = [
  {
    slug: 'lsu-freshman-application',
    title: 'LSU freshman application',
    steps: [
      {
        id: 'fa1',
        type: 'key_step',
        title: 'Create a Common App account',
        details: `LSU accepts **only the Common Application** from first-year students. The same application is used for LSU merit scholarships and, if you want it, for the Ogden Honors College.

Create your account as a **First-Year Student**.`,
        links: [{ label: 'Common App login for LSU', url: COMMON_APP }, FRESHMAN_PAGE],
      },
      {
        id: 'fa2',
        type: 'mandatory',
        title: 'Add LSU and finish every section',
        details: `1. Open the **College Search** tab, search for "Louisiana State University" and add it to **My Colleges**.
2. Complete every section under the **Common App** tab and the **Louisiana State University** tab until each one shows a green check.

Choose your intended major in the LSU section. Your other materials (transcript, scores) do **not** have to arrive before you submit, so do not hold the application back while you wait for them.`,
        links: [FRESHMAN_PAGE],
      },
      {
        id: 'fa3',
        type: 'key_step',
        title: 'Decide whether to send test scores',
        details: `The rule depends on your **cumulative weighted high school GPA**:

| Your weighted GPA | ACT/SAT |
| --- | --- |
| Below 3.5 | **Required** |
| 3.5 or higher | **Optional**. You choose on the Common App. |

- There is **no minimum score** for admission, and scores alone never decide the result.
- If you send scores, LSU uses your highest score and considers superscores for admission and scholarships.
- If you opt out at 3.5 or higher, LSU decides without scores, even if you sent them earlier. The page says you are not viewed negatively.`,
        links: [{ label: 'Test-optional FAQ', url: 'https://www.lsu.edu/admissions/apply/test-optional-faq.php' }],
      },
      {
        id: 'fa4',
        type: 'optional',
        title: 'Send your ACT or SAT scores',
        appliesTo: 'Required below a 3.5 weighted GPA. Optional at 3.5 or higher.',
        details: `Pick any one way to send them:

- Self-report them in **STARS** in your Admissions Portal.
- Self-report them on the **Common App**.
- Have ACT or College Board send them to LSU: **ACT code 1590**, **SAT code 6373**.
- Email an official score report, or a screenshot of your ACT or College Board portal, to your admissions counselor or admissions@lsu.edu. The screenshot must show your **full name, the test date and all scores from that date**.`,
        links: [FRESHMAN_PAGE],
      },
      {
        id: 'fa5',
        type: 'key_step',
        title: 'Send your academic record',
        details: `LSU needs a record from **every high school you attended**. Use either option.

**Option 1: STARS (self-reported).** After you apply, open STARS in your LSU Admissions Portal and enter your grades **exactly as they appear on your transcript**. Keep a copy of the transcript next to you.

**Option 2: Counselor sends the transcript.** List your counselor on the Common App. They are prompted to send it through Parchment Express (Naviance), the Common App, Slate.org, or email to admissions@lsu.edu. A sealed official paper transcript can also be mailed to **LSU Office of Admissions, 1146 Pleasant Hall, Baton Rouge, LA 70803**.`,
        links: [{ label: 'Self-reported academic record (STARS)', url: 'https://www.lsu.edu/admissions/apply/self-reported-academic-record.php' }],
      },
      {
        id: 'fa6',
        type: 'mandatory',
        title: 'Pay the $50 fee or use a waiver',
        details: `The application fee is **$50**. Eligible students can use a fee waiver. The LSU page does not explain the waiver process, so request it inside the Common App's fee waiver section and check that LSU accepted it before you submit.`,
        links: [FRESHMAN_PAGE],
        appliesTo: 'Fee waivers are for students who qualify on the Common App.',
      },
      {
        id: 'fa7',
        type: 'mandatory',
        title: 'Submit by Dec 1 for scholarship priority',
        deadline: 'priority',
        details: `**December 1** is the **priority deadline for scholarships**. The Common App is also your merit scholarship application, so submit by this date if you want to be considered for the most aid.`,
        links: [{ label: 'LSU scholarships', url: 'https://www.lsu.edu/financialaid/scholarships/index.php' }],
      },
      {
        id: 'fa8',
        type: 'mandatory',
        title: 'Final deadline: Feb 1',
        deadline: 'regular',
        details: `**February 1** is the regular decision deadline. The LSU page gives one set of dates for all entry terms and does not list separate deadlines per term, so confirm the date for your term with Undergraduate Admissions.`,
        links: [CONTACT],
      },
      {
        id: 'fa9',
        type: 'callout',
        title: 'How LSU reads your application',
        details: `Every application gets a comprehensive review of your overall high school performance, the **rigor of your courses**, your **grade trend**, how you did in courses related to your intended major (for computer science, math and science), and test scores if you sent them.

**Admitted class profile** (test-optional students excluded from the test ranges):

| Measure | Middle 50% | Average |
| --- | --- | --- |
| GPA | 3.6 to 4.1 | 3.9 |
| ACT | 24 to 29 | 27 |
| SAT | 1170 to 1350 | 1250 |`,
        links: [FRESHMAN_PAGE],
      },
    ],
  },
  {
    slug: 'lsu-transfer-application',
    title: 'LSU transfer application',
    steps: [
      {
        id: 'ta1',
        type: 'key_step',
        title: 'Check you qualify as a transfer',
        details: `You are a transfer applicant if you took college courses at another school **after high school graduation**. You must meet **all** of these:

- **30 or more** transferable, non-remedial credit hours from a regionally accredited college or university.
- A **2.5 GPA** on all transferable college work.
- A **C or better** in a college-level English course that met a general education requirement.
- A **C or better** in a college-level math course that met a general education requirement.

**Or** meet one of these instead: finish the **LSU Pathway Program** through LSU Eunice, or earn an **Associate of Science or Associate of Arts degree**.

ACT and SAT scores are **not required**. LSU also looks at your course pattern, grade trend, goals and special circumstances.`,
        links: [TRANSFER_PAGE, { label: 'Options to transfer', url: 'https://www.lsu.edu/admissions/apply/options-to-transfer.php' }],
      },
      {
        id: 'ta2',
        type: 'mandatory',
        title: 'Know how LSU counts your GPA',
        details: `LSU works out your GPA itself, so it may differ from the number on your transcript.

- **Counted:** every transferable course, including repeats and incompletes.
- **Left out:** W, WA, WB, WC, WD, WF, unsatisfactory and no-credit grades.
- **Pass/credit/satisfactory:** earns hours but is not in the GPA.
- **F:** counts as attempted hours (in the GPA) but not earned hours.
- Plus and minus grades are counted.
- If you change majors, all coursework is still checked against the transfer requirements.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta3',
        type: 'key_step',
        title: 'Create a transfer Common App account',
        details: `LSU uses **only the Common Application** and it also serves as the application for **all LSU merit scholarships**.

Sign up as a **transfer student** (this is a different login from the first-year Common App), then use **College Search** to add "Louisiana State University" to **My Colleges**.`,
        links: [{ label: 'Transfer Common App login', url: COMMON_APP_TRANSFER }, TRANSFER_PAGE],
      },
      {
        id: 'ta4',
        type: 'mandatory',
        title: 'Complete the Common App and LSU tabs',
        details: `Finish every section under the **Common App** tab and the **Louisiana State University** tab until each one has a green check. Pick the major you want to transfer into.

LSU's Common App is open for all 2027 entry terms. The transfer page does not list an application deadline, so ask Undergraduate Admissions for the date for your term.`,
        links: [CONTACT],
      },
      {
        id: 'ta5',
        type: 'key_step',
        title: 'Send transcripts from every college',
        details: `Send an **official transcript from every college or university you attended**.

- If you are **still enrolled**, send final transcripts from earlier schools and an **in-progress** transcript from your current school.
- Ask each Registrar's Office to send an **eSCRIP-SAFE** transcript to **admissions@lsu.edu**, or mail a **sealed official paper transcript** to **LSU Office of Enrollment Management, 1146 Pleasant Hall, Baton Rouge, LA 70803**.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta6',
        type: 'optional',
        title: 'Send your high school transcript',
        appliesTo: 'Only if you will have fewer than 30 transferable hours by the start of your first LSU term.',
        details: `If you will have **fewer than 30 transferable college-level hours** by the first day of the semester you are applying for, you must also send an **official high school transcript**.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta7',
        type: 'mandatory',
        title: 'Pay the $50 fee or use a waiver',
        details: `Pay the **$50 application fee**. Eligible students can request a **fee waiver** in the Common App.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta8',
        type: 'key_step',
        title: 'Submit your application',
        details: `Submit once every section has its green check. You can send transcripts after you submit, but LSU cannot decide until it has them.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta9',
        type: 'mandatory',
        title: 'Send a final transcript at term end',
        details: `When your current semester ends, send your **final transcript**. Make sure it lists any courses you are enrolled in for upcoming terms. Full admission needs every final official transcript.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta10',
        type: 'callout',
        title: 'Provisional admission',
        details: `If your final records cannot arrive before registration, LSU may admit you **provisionally**. You can still register for orientation, apply for housing and start advising while your courses finish.

It is **canceled** if Undergraduate Admissions does not receive your records within **30 days of the first day of classes**, or if the final review shows you do not qualify.`,
        links: [TRANSFER_PAGE],
      },
      {
        id: 'ta11',
        type: 'optional',
        title: 'If you are denied: appeal',
        appliesTo: 'Only if your application is denied.',
        details: `The transfer page lists a contact in Undergraduate Admissions for **admission appeals**. Write to them with what has changed since you applied, such as new grades or missing records, and keep copies of your documents.`,
        links: [TRANSFER_PAGE, CONTACT],
      },
    ],
  },
  {
    slug: 'lsu-reentry-application',
    title: 'LSU re-entry application',
    steps: [
      {
        id: 'ra1',
        type: 'key_step',
        title: 'Confirm you are a re-entry student',
        details: `You are a **re-entry student** if LSU once admitted you and you took classes, but you have **not been enrolled for one or more fall or spring semesters**.

Every re-entry student must apply, **no matter how many credit hours you tried at other schools**. If you never enrolled at LSU, you are a freshman or transfer applicant instead.`,
        links: [REENTRY_PAGE],
      },
      {
        id: 'ra2',
        type: 'key_step',
        title: 'Check the re-entry GPA rules',
        details: `To be readmitted you need:

- A **2.0 GPA on all your LSU coursework**.
- To meet the admission requirements of the **senior college** you want to return to.
- If you tried **30 or more hours** at another school, also a **2.5 cumulative GPA on all college work**.`,
        links: [REENTRY_PAGE, { label: 'Senior colleges', url: 'https://www.lsu.edu/admissions/academics/senior-colleges.php' }],
      },
      {
        id: 'ra3',
        type: 'mandatory',
        title: 'Confirm your deadline',
        details: `The re-entry page does **not list application deadlines or term start dates**. Call Undergraduate Admissions at **225-578-1175** or use the contact form to confirm the date for the term you want, before you request transcripts (they take time).

The page also does not mention account holds. If you left owing LSU money or with an unresolved hold, ask about it in the same call.`,
        links: [CONTACT],
      },
      {
        id: 'ra4',
        type: 'key_step',
        title: 'Apply online as Re-Entry',
        details: `Apply at the LSU Admissions application site and choose **Re-Entry**. Re-entry students do **not** use the Common App.

Pay the **$50 non-refundable application fee**. The page does not describe fee waivers for re-entry, so ask Admissions if the fee is a problem.`,
        links: [{ label: 'LSU re-entry application', url: 'https://admissions.lsu.edu/apply/?sr=8d9b553f-5d8b-4e65-ad38-c18d019b221d' }, REENTRY_PAGE],
      },
      {
        id: 'ra5',
        type: 'key_step',
        title: 'Request transcripts since LSU',
        details: `Request an **official transcript from every college or university you attended since leaving LSU**, even if you earned no credit, did not want credit, or the credit will not transfer.`,
        links: [REENTRY_PAGE],
      },
      {
        id: 'ra6',
        type: 'mandatory',
        title: 'Send them to LSU',
        details: `Transcripts must be official. Either:

- Mail them in a **sealed envelope** to **LSU Office of Enrollment Management, 1146 Pleasant Hall, Baton Rouge, LA 70803**, or
- Have the school send them through **eSCRIP-SAFE** to **admissions@lsu.edu**.`,
        links: [REENTRY_PAGE],
      },
    ],
  },
  {
    slug: 'lsu-international-freshman',
    title: 'International: first-year rules',
    steps: [
      {
        id: 'if1',
        type: 'key_step',
        title: 'Check first-year eligibility',
        appliesTo: 'International applicants with no college study after secondary school.',
        details: `You apply as a **first-year** student if you have **no post-secondary attendance**. You need:

- The **equivalent of a U.S. high school diploma**.
- An academic average of at least **3.0 on the U.S. 4.0 scale**. Only **academic** courses count. Physical education, vocational or technical, religion, art and music courses are left out.
- **Complete official secondary school records.**
- **ACT or SAT scores are strongly encouraged.**

If you have advanced exams, IB higher-level exams or study beyond the 12th year, send the certificates, transcripts and **course syllabi** so LSU can consider credit.`,
        links: [INTL_PAGE],
      },
      {
        id: 'if2',
        type: 'callout',
        title: 'First-year rules differ from U.S. applicants',
        details: `International first-year applicants follow the international page, not the U.S. freshman checklist, for:

- **Transcripts** (mailed, in the original language plus English).
- **Fee payment** (card online, or a check on a U.S. bank).
- **Deadlines**, which are earlier. See the deadline step.

The 3.5 GPA test-score rule on the U.S. freshman page does **not** appear on the international page. Scores are only "strongly encouraged".`,
        links: [INTL_PAGE],
      },
      {
        id: 'if3',
        type: 'recommended',
        title: 'Check the deadline for your term',
        details: `LSU's international page lists these dates, but they are for **2025 terms** and the page itself is out of date:

| Term | Date on the page |
| --- | --- |
| Spring 2025 | October 1, 2024 |
| Summer 2025 | March 15, 2025 |
| Fall 2025 | April 15, 2025 |

Do **not** assume the dates repeat. Confirm the current date for your term with Undergraduate Admissions. Also, LSU asks for all documents **at least 120 days before the semester starts**, which is earlier than these deadlines, so plan to finish well ahead.`,
        links: [INTL_PAGE, CONTACT],
      },
    ],
  },
  {
    slug: 'lsu-international-transfer',
    title: 'International: transfer rules',
    steps: [
      {
        id: 'it1',
        type: 'key_step',
        title: 'Check transfer eligibility',
        appliesTo: 'International applicants who studied after secondary school.',
        details: `Any **post-secondary attendance** means you apply as a **transfer** student.

- Transferable credit from outside the U.S. needs a **3.0 average**.
- If you have **fewer than 30 semester hours** of transferable credit, you must also meet the **first-year requirements**.
- Send **official transcripts** from each institution, listing courses and grades, plus **official course descriptions or syllabi** for credit evaluation.
- The school must be **accredited or recognized by its country's Ministry of Education** (or equivalent) and suitable for university-level credit.`,
        links: [INTL_PAGE],
      },
      {
        id: 'it2',
        type: 'mandatory',
        title: 'Know what does not transfer',
        details: `LSU does **not** transfer:

- **ESL** courses.
- Courses in a **native language other than English**.
- **Vocational or technical** courses.

Plan your schedule around this, because those credits will not shorten your degree.`,
        links: [INTL_PAGE],
      },
      {
        id: 'it3',
        type: 'mandatory',
        title: 'If you studied in the U.S. too',
        cond: 'If you also attended a U.S. college',
        details: `**U.S. regionally accredited college:** overall GPA of at least **2.50** and **30 semester hours**, including college-level English and math. Under 30 hours, the first-year requirements also apply.

**Mixed international and U.S. credit:**
- International coursework needs a **3.0 GPA**, and U.S. college work needs **2.5**.
- If your international GPA is below 3.0, you can still be admitted if you meet the U.S. transfer requirements and your **combined overall GPA is at least 2.50**.
- Only international courses passed with a **C or higher** count toward transfer credit.`,
        links: [INTL_PAGE],
      },
      {
        id: 'it4',
        type: 'recommended',
        title: 'Check the deadline for your term',
        details: `The international page lists only **2025** dates (Spring: Oct 1, 2024; Summer: Mar 15, 2025; Fall: Apr 15, 2025) and says nothing newer. Confirm the date for your term with Undergraduate Admissions. Documents are due **at least 120 days before the semester starts**.`,
        links: [INTL_PAGE, CONTACT],
      },
    ],
  },
  {
    slug: 'lsu-international-documents',
    title: 'International: fee, transcripts and credentials',
    steps: [
      {
        id: 'id1',
        type: 'key_step',
        title: 'Apply and pay the $50 fee',
        appliesTo: 'International applicants.',
        details: `Apply through the **Common App**. Pay the **$50 non-refundable fee** by **credit card online**, or mail a **check or money order drawn on a U.S. bank**.

You get an email confirming LSU received your application.`,
        links: [{ label: 'Common App login for LSU', url: COMMON_APP }, INTL_PAGE],
      },
      {
        id: 'id2',
        type: 'key_step',
        title: 'Order official transcripts',
        details: `Ask **every secondary school, college and university you attended** for an **official transcript**.

- Official means **prepared by the issuing school and sealed in its official envelope**.
- Send each in its **original language with an English translation**.`,
        links: [INTL_PAGE],
      },
      {
        id: 'id3',
        type: 'mandatory',
        title: 'Mail them 120 days early',
        details: `Mail to **LSU Office of Enrollment Management, 1146 Pleasant Hall, Baton Rouge, LA 70803**.

Send **all required documents at least 120 days before the semester starts**. International mail can take weeks, so start as soon as you apply.`,
        links: [INTL_PAGE],
      },
      {
        id: 'id4',
        type: 'callout',
        title: 'LSU evaluates your credentials',
        details: `LSU's **Office of Enrollment Management alone** evaluates international credentials and decides how your grading scale and courses compare to U.S. ones. The international page does not ask you to buy a third-party credential evaluation, so do not pay for one unless LSU asks.`,
        links: [INTL_PAGE],
      },
    ],
  },
  {
    slug: 'lsu-english-proficiency',
    title: 'International: English proficiency',
    steps: [
      {
        id: 'ep1',
        type: 'key_step',
        title: 'Check if you are exempt',
        appliesTo: 'International applicants whose first language is not English.',
        details: `You do **not** need an English test if you have **any one** of these (send official transcripts or scores as proof):

- A **U.S. high school diploma**, having attended **all four years** in the U.S.
- A **bachelor's degree from an accredited U.S. institution**.
- **SAT EBRW 500** or **ACT English 18**.
- **U.S. transfer** credit: a 2.50+ overall GPA on 30+ semester hours above remedial level, including college-level English and math (or two consecutive English courses), from a regionally accredited U.S. institution.
- Secondary or college study in a country where **English is the primary official language**.

LSU may still ask any applicant for a satisfactory TOEFL or IELTS score.`,
        links: [INTL_PAGE],
      },
      {
        id: 'ep2',
        type: 'alternative',
        title: 'Pick a test: TOEFL, IELTS or Duolingo',
        details: `Minimum scores for **automatic admission**:

| Test | Minimum |
| --- | --- |
| TOEFL (paper-based) | 550 |
| TOEFL (web-based) | 79 |
| IELTS | 6.5 |
| Duolingo English Test | 100 |

Choose the one you can take soonest and book early, since scores take days or weeks to reach LSU.`,
        links: [
          { label: 'TOEFL', url: 'https://www.ets.org/toefl' },
          { label: 'IELTS', url: 'https://ielts.org/' },
          { label: 'Duolingo English Test', url: 'https://englishtest.duolingo.com/' },
        ],
      },
      {
        id: 'ep3',
        type: 'mandatory',
        title: 'Send scores directly to LSU',
        cond: 'TOEFL or IELTS',
        details: `Send TOEFL or IELTS scores **directly from the testing organization's website**. LSU's TOEFL score recipient code is **6373**.`,
        links: [INTL_PAGE],
      },
      {
        id: 'ep4',
        type: 'mandatory',
        title: 'Take the English placement test',
        details: `**Most admitted international students** must take an English placement test **before registering for classes**.

**Exception:** transfer students who submitted a satisfactory TOEFL or IELTS score **and** received transfer credit for LSU English 1001 and 1002 (or 1004 and 1005) with a **C or better** in each.`,
        links: [INTL_PAGE],
      },
    ],
  },
  {
    slug: 'lsu-international-enrollment',
    title: 'International: funds, I-20 and visa',
    steps: [
      {
        id: 'ie1',
        type: 'key_step',
        title: 'Submit financial documents',
        appliesTo: 'International applicants who need an F-1 or J-1 visa.',
        details: `Once you are **fully and unconditionally admitted**, the **International Services Office (ISO)** emails you instructions.

You must show you have enough funds for **at least one academic year** of estimated expenses. The LSU page does not give a dollar amount, so use the figures in the ISO instructions and in LSU's estimated cost of attendance.`,
        links: [{ label: 'International Services Office', url: 'https://www.lsu.edu/intlpro/is/index.php' }, { label: 'LSU tuition and fees', url: 'https://www.lsu.edu/financialaid/cost/index.php' }],
      },
      {
        id: 'ie2',
        type: 'key_step',
        title: 'Receive your I-20 or DS-2019',
        details: `After ISO checks your financial support, it issues your **Certificate of Eligibility**: the **I-20** for an **F-1** student visa, or the **DS-2019** for a **J-1**.

You need this document to apply for the visa. Check that your name, date of birth and program are spelled exactly as in your passport.`,
        links: [{ label: 'International Services Office', url: 'https://www.lsu.edu/intlpro/is/index.php' }],
      },
      {
        id: 'ie3',
        type: 'key_step',
        title: 'Apply for your student visa',
        details: `Apply at a **U.S. Consulate or Embassy** abroad as soon as you have your I-20 or DS-2019, because processing can take a long time. **Canadian citizens** do not need a visa.

Before the interview you normally also pay the **I-901 SEVIS fee**. LSU's admitted-student page does not cover it, so follow the government instructions below and ask ISO if unsure.`,
        links: [
          { label: 'LSU visa information', url: 'https://lsu.edu/intlpro/is/prospective-students/visa.php' },
          { label: 'U.S. Department of State: student visas', url: 'https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html' },
          { label: 'Study in the States (DHS)', url: 'https://studyinthestates.dhs.gov/students' },
          { label: 'EducationUSA advising', url: 'https://educationusa.state.gov/' },
        ],
      },
      {
        id: 'ie4',
        type: 'mandatory',
        title: 'Activate your myLSU account',
        details: `Go to my.lsu.edu, enter your **myLSU username** (shown in the Admissions Portal, for example mtiger1), choose **Forgot Password**, and create a password. Features unlock about **24 hours** after you activate. Sign in with the myLSU username, not your personal email.`,
        links: [{ label: 'International admitted student page', url: 'https://www.lsu.edu/admissions/admitted/international.php' }],
      },
      {
        id: 'ie5',
        type: 'recommended',
        title: 'Ask ISO about arrival and check-in',
        details: `LSU's admitted-student page does **not** explain arrival dates, immigration check-in or health insurance. Contact your admissions counselor or ISO early and ask:

- When you may enter the U.S. on your visa.
- What you must do on arrival to stay in status.
- Whether health insurance is required.`,
        links: [{ label: 'International Services Office', url: 'https://www.lsu.edu/intlpro/is/index.php' }],
      },
    ],
  },
]
