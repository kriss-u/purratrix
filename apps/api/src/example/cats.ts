/**
 * The example: Whisker Wood Cat Rescue, a made-up shelter. Its roadmaps use every part of Purratrix (categories, a schedule passed down a category,
 * periods, deadlines, attributes the reader answers and one an admin sets, a roadmap only one cohort can open, and a bucket two roadmaps share), so a
 * new install has something to look at. The advice is general; the links go to well-known cat welfare charities.
 *
 * @module
 */

import type { AttributeSource, ConditionClauseT, Imported, Labels, RoadmapOutline, ScheduleRules, TaskOutline } from '@purratrix/graph-core'

/** A period or a kind of deadline the example sets up. */
export type ExampleEntry = {
  /** Its key. */
  key: string
  /** Its name. */
  name: string
  /** What it is for. */
  description: string
}

/** The example's schedule. */
export type ExampleSchedule = {
  /** Its name. */
  name: string
  /** What it is for. */
  description: string
  /** When each kind of deadline falls in each period. */
  rules: ScheduleRules
}

/** An attribute the example sets up. */
export type ExampleAttribute = {
  /** Its key. */
  key: string
  /** Its name. */
  name: string
  /** The question a person answers. */
  question: string
  /** What the people are called in a sentence. */
  noun: string
  /** Always a choice of options here. */
  kind: 'choice'
  /** Who gives the value: the person, or an admin. */
  source: AttributeSource
  /** Its options. */
  options: {
    /** The option's key. */
    key: string
    /** Its name. */
    label: string
    /** How a person says it about themselves, for a self-answered attribute. */
    statement?: string
  }[]
}

/** The example's bucket: named task groups. */
export type ExampleBucket = {
  /** The bucket's title. */
  title: string
  /** Its items. */
  items: {
    /** The item's id, which roadmaps import it by. */
    id: string
    /** Its name. */
    name: string
    /** Its tasks. */
    tasks: TaskOutline[]
  }[]
}

/** The rescue's two adoption drives. */
export const PERIODS: ExampleEntry[] = [
  { key: 'spring_drive', name: 'Spring drive', description: 'The spring adoption drive. Applications open in January and most cats go home in April.' },
  { key: 'autumn_drive', name: 'Autumn drive', description: 'The autumn adoption drive, for the kittens born over the summer. Most go home in October.' },
]

/** The deadlines of an adoption drive. */
export const DEADLINE_TYPES: ExampleEntry[] = [
  { key: 'applications_close', name: 'Applications close', description: 'The last day the rescue takes adoption applications for the drive.' },
  { key: 'home_visit', name: 'Home visit by', description: "The day by which a volunteer has visited the adopter's home." },
  { key: 'adoption_day', name: 'Adoption day', description: 'The day adopters collect their cat from the rescue.' },
]

/** The schedule both adoption roadmaps follow, set on the Adoption category. Every date is in the drive's own year. */
export const SCHEDULE: ExampleSchedule = {
  name: 'Adoption drives',
  description: "The rescue's two adoption drives a year. Both adoption roadmaps follow it through the Adoption category.",
  rules: {
    applications_close: { spring_drive: { month: 3, day: 15, yearOffset: 0 }, autumn_drive: { month: 9, day: 15, yearOffset: 0 } },
    home_visit: { spring_drive: { month: 4, day: 1, yearOffset: 0 }, autumn_drive: { month: 10, day: 1, yearOffset: 0 } },
    adoption_day: { spring_drive: { month: 4, day: 12, yearOffset: 0 }, autumn_drive: { month: 10, day: 12, yearOffset: 0 } },
  },
}

/** What adopters say about their home and pets, and the role an admin gives helpers. */
export const ATTRIBUTES: ExampleAttribute[] = [
  {
    key: 'home',
    name: 'Your home',
    question: 'Where will your cat live?',
    noun: 'adopters',
    kind: 'choice' as const,
    source: 'self' as const,
    options: [
      { key: 'flat', label: 'Flat or apartment', statement: 'I live in a flat or apartment' },
      { key: 'house', label: 'House with a garden', statement: 'I live in a house with a garden' },
    ],
  },
  {
    key: 'other_pets',
    name: 'Other pets',
    question: 'Do you have other pets at home?',
    noun: 'adopters',
    kind: 'choice' as const,
    source: 'self' as const,
    options: [
      { key: 'none', label: 'No other pets', statement: 'I have no other pets' },
      { key: 'cat', label: 'Another cat', statement: 'I already have a cat' },
      { key: 'dog', label: 'A dog', statement: 'I have a dog' },
    ],
  },
  {
    key: 'rescue_role',
    name: 'Rescue role',
    question: 'What do you do at the rescue?',
    noun: 'helpers',
    kind: 'choice' as const,
    source: 'admin' as const,
    options: [
      { key: 'volunteer', label: 'Volunteer' },
      { key: 'foster_carer', label: 'Foster carer' },
    ],
  },
]

/** The words on the home page. */
/** The home page's words for a rescue. */
export const LABELS: Labels = { browse: "Browse the rescue's roadmaps", filterTop: 'Topic', filterRows: 'Kind' }

const flat: ConditionClauseT[] = [{ facet: 'home', op: 'is', values: ['flat'] }]
const house: ConditionClauseT[] = [{ facet: 'home', op: 'is', values: ['house'] }]
const hasPets: ConditionClauseT[] = [{ facet: 'other_pets', op: 'isNot', values: ['none'] }]
const hasCat: ConditionClauseT[] = [{ facet: 'other_pets', op: 'is', values: ['cat'] }]
const hasDog: ConditionClauseT[] = [{ facet: 'other_pets', op: 'is', values: ['dog'] }]
/** Who can open the volunteer handbook: helpers an admin marked as volunteers. */
export const VOLUNTEERS: ConditionClauseT[] = [{ facet: 'rescue_role', op: 'is', values: ['volunteer'] }]

const ICC = { label: 'International Cat Care', url: 'https://icatcare.org' }
const CATS_PROTECTION = { label: 'Cats Protection', url: 'https://www.cats.org.uk' }
const ASPCA = { label: 'ASPCA cat care', url: 'https://www.aspca.org/pet-care/cat-care' }

/** The bucket both adoption roadmaps take their home checks from: change a task here and both follow. */
export const BUCKET: ExampleBucket = {
  title: 'Home checks',
  items: [
    {
      id: 'cat-proof',
      name: 'Cat-proof your home',
      tasks: [
        { title: 'Tidy away cables and cords', type: 'mandatory', details: 'Kittens chew. Clip cables out of reach or cover them.' },
        { title: 'Move toxic plants out', type: 'mandatory', details: 'Lilies are deadly to cats, even the pollen. Check every plant before your cat arrives.' },
        { title: 'Fit window and balcony nets', type: 'mandatory', when: flat, details: 'Cats fall from open windows and balconies more often than people expect.' },
        { title: 'Check the garden fence for gaps', type: 'recommended', when: house },
      ] satisfies TaskOutline[],
    },
    {
      id: 'starter-kit',
      name: 'Starter kit',
      tasks: [
        { title: 'Litter tray and litter', type: 'mandatory' },
        { title: 'Food and water bowls', type: 'mandatory' },
        { title: 'A secure carrier', type: 'mandatory' },
        { title: 'Scratching post', type: 'recommended', details: 'A tall, sturdy post saves your sofa.' },
        { title: 'A cosy bed and a few toys', type: 'optional' },
      ] satisfies TaskOutline[],
    },
    {
      id: 'vet',
      name: 'Vet and microchip',
      tasks: [
        { title: 'Register with a local vet', type: 'mandatory' },
        { title: 'Put the microchip in your name', type: 'mandatory', details: 'The rescue sends you the transfer details on adoption day.' },
        { title: 'Look into pet insurance', type: 'recommended' },
      ] satisfies TaskOutline[],
    },
  ],
}

/** Roadmaps, by the category path they go in. `term` is a period and year; `access` limits who can open it. */
export type ExampleRoadmap = {
  /** The category it goes in: the top category's name, then the child's. */
  category: [string, string]
  /** Its title. */
  title: string
  /** Its term. */
  term?: {
    /** The period's key. */
    period: string
    /** The year. */
    year: number
  }
  /** Who can open it, when not everyone. */
  access?: ConditionClauseT[]
  /** Builds its outline; `bucket` gives a bucket item to use as a step's tasks. */
  outline: (bucket: (itemId: string) => Imported) => RoadmapOutline
}

/** A category the example sets up. */
export type CategorySpec = {
  /** Its name. */
  name: string
  /** What it is for. */
  description?: string
  /** Whether the home page only announces it ("coming soon"), with no roadmap yet. */
  comingSoon?: boolean
}

/** A top category, with its children. */
export type TopCategorySpec = CategorySpec & {
  /** The categories under it. */
  children: CategorySpec[]
  /** Whether it sets the example's schedule, which its roadmaps then follow. */
  schedule?: boolean
}

/** The categories, with those that only say "coming soon" on the home page. */
export const CATEGORIES: TopCategorySpec[] = [
  {
    name: 'Adoption',
    description: 'Giving a rescue cat a home, from applying to the first weeks together.',
    schedule: true,
    children: [{ name: 'Adopt a kitten' }, { name: 'Adopt an adult cat' }, { name: 'Foster a cat', comingSoon: true }],
  },
  {
    name: 'Cat care',
    description: 'Looking after a cat once it is home, at each age.',
    children: [{ name: "A kitten's first year" }, { name: 'Caring for a senior cat', comingSoon: true }],
  },
  { name: 'Volunteering', description: 'For people who help at the rescue.', children: [{ name: 'Volunteer handbook' }] },
]

const nextSpring = () => ({ period: 'spring_drive', year: new Date().getFullYear() + 1 })

/** The example's roadmaps. */
export const ROADMAPS: ExampleRoadmap[] = [
  {
    category: ['Adoption', 'Adopt a kitten'],
    title: 'Adopt a kitten',
    term: nextSpring(),
    outline: (bucket) => ({
      id: 'kitten',
      steps: [
        {
          stage: 'Get ready',
          title: 'Decide if a kitten fits your life',
          details: 'Kittens are a lot of fun and a lot of work: they need feeding four times a day at first, and company. A cat can live for 15 to 20 years.',
          links: [ICC],
          tasks: [
            { title: 'Plan who feeds them while you are out', type: 'recommended' },
            { title: 'Budget for food, litter and the vet', type: 'recommended' },
            { title: 'Indoor-only', type: 'alternative', details: 'Safest, especially near busy roads. Plan plenty of play and climbing.' },
            { title: 'Indoor with a catio', type: 'alternative', details: 'A closed outdoor run gives fresh air without the risks.' },
            { title: 'Read about kitten behaviour', type: 'optional' },
          ],
        },
        { title: 'Get your home ready', details: 'Do these before you apply: the home visit checks them.', imported: bucket('cat-proof') },
        { title: 'Buy the starter kit', imported: bucket('starter-kit') },
        {
          stage: 'Apply',
          title: 'Send your application',
          deadline: 'applications_close',
          details: 'Applications for each adoption drive close on the date shown. We read every one and reply within a week.',
          tasks: [
            { title: 'Fill in the adoption form', type: 'mandatory' },
            { title: 'Show proof of address', type: 'mandatory' },
            { title: "Get your landlord's permission", type: 'mandatory', when: flat },
            { title: 'Tell us about your other pets', type: 'recommended', when: hasPets },
          ],
        },
        {
          title: 'Have a home visit',
          deadline: 'home_visit',
          tasks: [
            { title: 'Book a time with a volunteer', type: 'mandatory' },
            { title: 'The visit takes about half an hour. It is a friendly chat, not an inspection.', type: 'callout' },
          ],
        },
        {
          stage: 'Meet',
          title: 'Meet the kittens',
          tasks: [
            { title: 'Visit at least twice before you choose', type: 'recommended' },
            { title: 'Ask the foster carer about the litter', type: 'anytime' },
            { title: 'Bring everyone who lives with you', type: 'optional' },
          ],
        },
        {
          title: 'Choose your kitten',
          tasks: [
            { title: 'Think about adopting two together', type: 'recommended', details: 'Two kittens keep each other busy and learn manners from each other.' },
            { title: 'Pay the adoption fee', type: 'mandatory', details: 'It covers vaccinations, a microchip, worming and neutering.' },
          ],
        },
        {
          stage: 'Bring them home',
          title: 'Adoption day',
          deadline: 'adoption_day',
          tasks: [
            { title: 'Bring a secure carrier', type: 'mandatory' },
            { title: 'Collect the vaccination card', type: 'mandatory' },
          ],
        },
        { title: 'Register with a vet', imported: bucket('vet') },
        {
          title: 'The first two weeks',
          details: 'Start small. A kitten feels safe in one room, then explores the rest of the home as it grows confident.',
          links: [CATS_PROTECTION],
          tasks: [
            { title: 'Start in one quiet room', type: 'recommended' },
            { title: 'Swap scents before they meet your cat', type: 'mandatory', when: hasCat, details: 'Rub a cloth on each cat and leave it with the other for a few days.' },
            { title: 'Keep your dog on a lead at first meetings', type: 'mandatory', when: hasDog },
            { title: 'Play a little every day', type: 'anytime' },
          ],
        },
      ],
      goal: { title: 'Welcome home!' },
    }),
  },
  {
    category: ['Adoption', 'Adopt an adult cat'],
    title: 'Adopt an adult cat',
    term: nextSpring(),
    outline: (bucket) => ({
      id: 'adult',
      steps: [
        {
          stage: 'Get ready',
          title: 'Think about the cat you want',
          details: 'Adult cats have settled personalities, so you can choose one that suits your home. Older cats wait the longest for a home.',
          links: [ASPCA],
          tasks: [
            { title: 'Calm lap cat or playful explorer?', type: 'recommended' },
            { title: 'Ask about cats who have waited longest', type: 'recommended' },
            { title: 'Consider a bonded pair', type: 'optional' },
          ],
        },
        { title: 'Get your home ready', imported: bucket('cat-proof') },
        { title: 'Buy the starter kit', imported: bucket('starter-kit') },
        {
          stage: 'Apply',
          title: 'Send your application',
          deadline: 'applications_close',
          tasks: [
            { title: 'Fill in the adoption form', type: 'mandatory' },
            { title: "Get your landlord's permission", type: 'mandatory', when: flat },
          ],
        },
        { title: 'Have a home visit', deadline: 'home_visit', tasks: [{ title: 'Book a time with a volunteer', type: 'mandatory' }] },
        {
          stage: 'Meet',
          title: 'Read their history card',
          details: 'Every cat has a card with what we know: where they came from, their health, and what they like and dislike.',
          tasks: [
            { title: 'Note any health needs', type: 'recommended' },
            { title: 'Ask about their quirks', type: 'recommended' },
          ],
        },
        {
          title: 'Meet your match',
          tasks: [
            { title: 'Sit quietly and let them come to you', type: 'recommended' },
            { title: 'Arrange a meeting with your dog at the rescue', type: 'mandatory', when: hasDog },
          ],
        },
        {
          stage: 'Bring them home',
          title: 'Adoption day',
          deadline: 'adoption_day',
          tasks: [
            { title: 'Bring a secure carrier', type: 'mandatory' },
            { title: 'Pay the adoption fee', type: 'mandatory' },
          ],
        },
        { title: 'Register with a vet', imported: bucket('vet') },
        {
          title: 'Settling in',
          details: 'Most adult cats take two to four weeks to feel at home. Some take longer, and that is fine.',
          tasks: [
            { title: 'Give them a hiding place', type: 'recommended' },
            { title: 'Keep their old routine for the first month', type: 'recommended' },
            { title: 'Keep them in for three weeks before going out', type: 'mandatory', when: house },
            { title: 'Add shelves and window perches', type: 'recommended', when: flat },
          ],
        },
      ],
      goal: { title: 'Home for good' },
    }),
  },
  {
    category: ['Cat care', "A kitten's first year"],
    title: "A kitten's first year",
    outline: () => ({
      id: 'year',
      steps: [
        {
          stage: 'Vaccinations',
          title: '8 weeks: first vet visit',
          links: [ICC],
          tasks: [
            { title: 'First vaccinations', type: 'mandatory' },
            { title: 'Worming and flea treatment', type: 'mandatory' },
            { title: 'Ask about pet insurance', type: 'recommended' },
          ],
        },
        { title: '12 weeks: second vaccinations', tasks: [{ title: 'Second vaccinations', type: 'mandatory' }] },
        {
          title: '16 weeks: booster',
          tasks: [
            { title: 'Booster vaccination', type: 'mandatory' },
            { title: 'Check the microchip details are yours', type: 'recommended' },
          ],
        },
        {
          stage: 'Growing up',
          title: '4 months: neutering',
          tasks: [
            { title: 'Book the operation', type: 'mandatory' },
            { title: 'Neutered cats live longer, and it prevents unplanned litters.', type: 'callout' },
          ],
        },
        {
          title: '6 months: play and exploring',
          tasks: [
            { title: 'Supervised time in the garden', type: 'recommended', when: house },
            { title: 'Shelves and a tall scratching post', type: 'recommended', when: flat },
            { title: 'Two short play sessions a day', type: 'anytime' },
          ],
        },
        { title: '12 months: first annual check-up', tasks: [{ title: 'Yearly booster and health check', type: 'mandatory' }] },
      ],
      goal: { title: 'Happy first birthday!' },
    }),
  },
  {
    category: ['Volunteering', 'Volunteer handbook'],
    title: 'Volunteer handbook',
    access: VOLUNTEERS,
    outline: () => ({
      id: 'volunteer',
      steps: [
        {
          stage: 'Before your first shift',
          title: 'Complete your induction',
          tasks: [
            { title: 'Read the cat handling guide', type: 'mandatory' },
            { title: 'Shadow an experienced volunteer', type: 'mandatory' },
          ],
        },
        {
          stage: 'On shift',
          title: 'Learn the daily routine',
          tasks: [
            { title: 'Morning feeds and fresh water', type: 'mandatory' },
            { title: 'Clean the litter trays', type: 'mandatory' },
            { title: 'Sit with the shy cats', type: 'recommended' },
            { title: "Update each cat's notes", type: 'anytime' },
          ],
        },
        {
          title: 'Help at an adoption drive',
          tasks: [
            { title: 'Greet visitors', type: 'recommended' },
            { title: 'Run home visits', type: 'optional' },
          ],
        },
      ],
      goal: { title: 'Thank you for helping!' },
    }),
  },
]
