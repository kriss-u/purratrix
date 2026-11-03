import { compileRoadmap, type RoadmapDocT } from '@ecm/graph-core'
import { eq, sql } from 'drizzle-orm'
import { db, roadmap as roadmapTable, roadmapPublished, roadmapVersion } from './db.js'

type Extra = {
  why?: string
  deadline?: string
  condition?: string
  parent?: string
  link?: boolean
  anytime?: boolean
}

type NodeInput = [id: string, type: string, title: string, x: number, y: number, w: number, h: number, extra?: Extra]

const LSU = { label: 'LSU Admissions', url: 'https://www.lsu.edu/admissions/' }

/**
 * Builds the sample Computer Science Bachelor's roadmap document laid out like the hi-fi RM-01 screen.
 */
function buildDoc(): RoadmapDocT {
  const specs: NodeInput[] = [
    ['a1', 'key_step', 'Learn about the degree', 70, 60, 170, 64, { why: 'Understand what the degree covers before you commit.', link: true }],
    ['a2', 'key_step', 'Check if LSU fits you', 265, 60, 170, 64, { why: 'Compare the program with your goals.' }],
    ['a3', 'key_step', 'Prepare documents', 620, 60, 200, 64, { why: 'Gather everything you need before you apply.' }],
    ['g1', 'group_box', '', 255, 170, 190, 128],
    ['s1', 'optional', 'Talk to a school counselor', 267, 182, 166, 48, { parent: 'g1', why: 'Only some applicants need this.' }],
    ['s2', 'anytime', 'Visit campus', 267, 242, 166, 44, { parent: 'g1', why: 'Order is not strict.' }],
    ['c1', 'callout', 'Below 3.5 you must send an ACT or SAT score. At 3.5 or higher it is optional.', 452, 194, 142, 160],
    ['g2', 'group_box', '', 600, 170, 240, 276],
    ['s3', 'key_step', 'Check the GPA and test rule', 612, 182, 216, 56, { parent: 'g2', why: 'Your weighted GPA decides whether a test score is required.' }],
    ['s4', 'optional', 'Take the ACT or SAT', 612, 256, 216, 48, { parent: 'g2', condition: 'If GPA under 3.5' }],
    ['s5', 'sub_step', 'Ask for your transcript', 612, 318, 216, 48, { parent: 'g2' }],
    ['s6', 'sub_step', 'List your activities', 612, 378, 216, 48, { parent: 'g2' }],
    ['b1', 'key_step', 'Create a Common App account', 640, 500, 190, 64, { link: true }],
    ['b2', 'key_step', 'Fill out the LSU application', 430, 500, 190, 64, { link: true }],
    ['b3', 'key_step', 'Pay the $50 fee', 210, 500, 190, 64],
    ['g3', 'group_box', '', 210, 610, 190, 70],
    ['s7', 'alternative', 'Get a fee waiver', 222, 622, 166, 46, { parent: 'g3' }],
    ['g4', 'group_box', '', 430, 610, 190, 190],
    ['s8', 'sub_step', 'Apply by Dec 1 for scholarships', 442, 622, 166, 64, { parent: 'g4', deadline: '2026-12-01' }],
    ['s9', 'recommended', 'Finish the test score check before you apply', 442, 700, 166, 88, { parent: 'g4' }],
    ['g5', 'subroadmap_group', 'For international applicants', 640, 610, 190, 146],
    ['s10', 'sub_step', 'English test', 652, 646, 166, 44, { parent: 'g5' }],
    ['s11', 'sub_step', 'Credential evaluation', 652, 700, 166, 44, { parent: 'g5' }],
    ['c2', 'key_step', 'Check your application status', 230, 830, 190, 64],
    ['c3', 'key_step', 'Send final transcripts', 450, 830, 190, 64],
    ['g6', 'group_box', '', 230, 940, 190, 80],
    ['s12', 'optional', 'Apply for financial aid', 242, 952, 166, 56, { parent: 'g6' }],
    ['g7', 'group_box', '', 450, 940, 190, 80],
    ['s13', 'sub_step', 'Meet the Feb 1 regular deadline', 462, 952, 166, 56, { parent: 'g7', deadline: '2027-02-01' }],
    ['d1', 'key_step', 'Accept your offer', 700, 1130, 170, 64],
    ['d2', 'key_step', 'Go to orientation', 490, 1130, 170, 64],
    ['d3', 'key_step', 'Start your first semester', 290, 1130, 170, 64],
    ['d4', 'milestone', 'First day as an LSU student', 60, 1130, 200, 64],
    ['g8', 'group_box', '', 490, 1240, 170, 80],
    ['s14', 'optional', 'Apply for housing', 502, 1252, 146, 56, { parent: 'g8' }],
  ]

  const nodes = specs.map(([id, typeKey, title, x, y, w, h, extra]) => ({
    source: 'inline' as const,
    id,
    typeKey,
    x,
    y,
    w,
    h,
    parentId: extra?.parent,
    anytime: extra?.anytime ?? false,
    content: {
      title,
      why: extra?.why ?? '',
      links: extra?.link ? [LSU] : [],
      requirement: 'required' as const,
      deadline: extra?.deadline ? { date: extra.deadline, type: 'priority' } : undefined,
      conditionText: extra?.condition,
      rule: null,
    },
  }))

  const route = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c2', 'c3', 'd1', 'd2', 'd3', 'd4']
  const vias: Record<string, { x: number; y: number }[]> = {
    'a3>b1': [{ x: 890, y: 92 }, { x: 890, y: 532 }],
    'b3>c2': [{ x: 150, y: 532 }, { x: 150, y: 862 }],
    'c3>d1': [{ x: 890, y: 862 }, { x: 890, y: 1162 }],
  }
  const edges: RoadmapDocT['edges'] = route.slice(0, -1).map((id, i) => {
    const target = route[i + 1]!
    return {
      id: `r-${id}-${target}`,
      source: id,
      target,
      connectorKey: 'route',
      via: vias[`${id}>${target}`],
    }
  })
  const dotted: [string, string][] = [
    ['a2', 'g1'], ['a3', 'g2'], ['c1', 's4'], ['b3', 'g3'], ['b2', 'g4'],
    ['b1', 'g5'], ['c2', 'g6'], ['c3', 'g7'], ['d2', 'g8'],
  ]
  dotted.forEach(([source, target]) =>
    edges.push({ id: `d-${source}-${target}`, source, target, connectorKey: 'dotted' }),
  )

  return {
    schemaVersion: 1,
    rootNodeId: 'a1',
    stages: [
      { id: 'st1', label: 'Explore', x: 40, y: 60, h: 64 },
      { id: 'st2', label: 'Prepare', x: 530, y: 60, h: 64 },
      { id: 'st3', label: 'Apply', x: 858, y: 500, h: 64 },
      { id: 'st4', label: 'After you apply', x: 190, y: 830, h: 64 },
      { id: 'st5', label: 'Enroll', x: 858, y: 1130, h: 64 },
    ],
    // The route starts above the first step and ends below the last one.
    nodes: nodes.map((n) => (n.id === 'a1' ? { ...n, startLine: { side: 'top' as const, length: 40 } } : n.id === 'd4' ? { ...n, endLine: { side: 'bottom' as const, length: 60 } } : n)),
    edges,
  }
}

/**
 * Inserts the sample roadmap, its published version and the compiled graph so the public site has content.
 */
export async function seedSampleRoadmap(): Promise<void> {
  const doc = buildDoc()
  const { graph, issues } = compileRoadmap(doc)
  if (issues.length) throw new Error(`Sample roadmap has issues: ${JSON.stringify(issues)}`)

  const [roadmap] = await db
    .insert(roadmapTable)
    .values({
      slug: 'computer-science-bachelors',
      title: 'Computer Science roadmap',
      program: 'Computer Science',
      degree: "Bachelor's (freshman)",
    })
    .onConflictDoUpdate({ target: roadmapTable.slug, set: { title: 'Computer Science roadmap' } })
    .returning()
  await db.delete(roadmapVersion).where(eq(roadmapVersion.roadmapId, roadmap!.id))
  const [version] = await db
    .insert(roadmapVersion)
    .values({ roadmapId: roadmap!.id, number: 1, state: 'published', doc, label: 'Initial seed' })
    .returning()
  await db.update(roadmapTable).set({ publishedVersionId: version!.id }).where(eq(roadmapTable.id, roadmap!.id))
  await db
    .insert(roadmapPublished)
    .values({ roadmapId: roadmap!.id, versionId: version!.id, compileRev: 1, graph })
    .onConflictDoUpdate({
      target: roadmapPublished.roadmapId,
      set: { versionId: version!.id, graph, compileRev: sql`${roadmapPublished.compileRev} + 1` },
    })
}
