import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTree, categoryCards, isActive, pathOf, placementProblem, type CategoryNode } from './categoryTree.ts'

const node = (id: string, parentId: string | null, name: string, extra: Partial<CategoryNode> = {}): CategoryNode => ({ id, parentId, name, abbreviation: null, position: 0, comingSoon: false, state: 'active', ...extra })

// Engineering > CSE > (Bachelor's, Master's); Science > Biology; a lone top-level Certificate category.
const ROWS = [
  node('eng', null, 'Engineering'),
  node('cse', 'eng', 'Computer Science', { abbreviation: 'CSE' }),
  node('cse-ba', 'cse', "Bachelor's", { position: 0 }),
  node('cse-ma', 'cse', "Master's", { position: 1 }),
  node('sci', null, 'Science'),
  node('bio', 'sci', 'Biology'),
  node('bio-ma', 'bio', "Master's"),
  node('cert', null, 'Certificate'),
]

test('a path runs from the top of the tree down', () => {
  const tree = buildTree(ROWS)
  assert.deepEqual(pathOf(tree, 'cse-ma'), ['Engineering', 'Computer Science', "Master's"])
  assert.deepEqual(pathOf(tree, 'eng'), ['Engineering'])
})

test('the tree is at most four deep, and nothing goes inside itself', () => {
  const tree = buildTree([...ROWS, node('track', 'cse-ma', 'Thesis')])
  assert.equal(placementProblem(tree, null, 'cse-ma'), null, 'a fourth level is allowed')
  assert.match(placementProblem(tree, null, 'track')!, /at most 4/, 'a fifth is not')
  assert.match(placementProblem(tree, 'eng', 'cse')!, /inside itself/)
  assert.match(placementProblem(tree, 'eng', 'eng')!, /inside itself/)
  // Moving a two-level branch (Biology > Master's) under a third-level category would make it five deep.
  assert.match(placementProblem(tree, 'bio', 'cse-ma')!, /at most 4/)
  assert.equal(placementProblem(tree, 'bio', 'cse'), null)
  assert.equal(placementProblem(tree, 'cse', null), null, 'moving to the top is fine')
})

test('an archived category hides everything under it', () => {
  const tree = buildTree(ROWS.map((r) => (r.id === 'cse' ? { ...r, state: 'archived' } : r)))
  assert.equal(isActive(tree, 'cse-ma'), false)
  assert.equal(isActive(tree, 'eng'), true)
  assert.match(placementProblem(tree, null, 'cse')!, /Restore/)
})

test('leaf categories are rows on their parent’s card, in the editors’ order', () => {
  const cards = categoryCards(ROWS, [
    { categoryId: 'cse-ma', slug: 'cse-ma-2027', title: 'CSE MS 2027' },
    { categoryId: 'cse-ba', slug: 'cse-ba-2027', title: 'CSE BS 2027' },
  ])
  assert.equal(cards.length, 1)
  const [cse] = cards
  assert.equal(cse!.name, 'Computer Science')
  assert.equal(cse!.abbreviation, 'CSE')
  assert.deepEqual(cse!.context, ['Engineering'])
  assert.equal(cse!.top, 'Engineering')
  assert.equal(cse!.status, 'available')
  assert.deepEqual(cse!.rows.map((r) => r.name), ["Bachelor's", "Master's"])
})

test('coming soon shows until something is published, and archived branches never show', () => {
  const rows = ROWS.map((r) => (r.id === 'bio-ma' || r.id === 'cert' ? { ...r, comingSoon: true } : r.id === 'cse-ma' ? { ...r, comingSoon: true } : r))
  const cards = categoryCards(rows, [{ categoryId: 'cse-ma', slug: 'm', title: 'M' }])
  assert.deepEqual(cards.map((c) => [c.name, c.status]), [['Computer Science', 'available'], ['Biology', 'coming_soon'], ['Certificate', 'coming_soon']])
  assert.deepEqual(cards[0]!.rows.map((r) => [r.name, r.status]), [["Master's", 'available']], 'a published level is no longer coming soon')
  assert.deepEqual(cards[1]!.rows.map((r) => [r.name, r.status]), [["Master's", 'coming_soon']])
  assert.deepEqual(cards[2]!.rows, [], 'a coming-soon category with nothing under it is a card of its own')

  const archived = categoryCards(rows.map((r) => (r.id === 'sci' ? { ...r, state: 'archived' } : r)), [])
  assert.ok(!archived.some((c) => c.name === 'Biology'))
})

test('a category with sub-categories lists its own roadmaps by title', () => {
  const cards = categoryCards(ROWS, [{ categoryId: 'cse', slug: 'overview', title: 'CSE overview' }, { categoryId: 'cert', slug: 'c', title: 'Data certificate' }])
  const cse = cards.find((c) => c.name === 'Computer Science')!
  assert.deepEqual(cse.rows.map((r) => [r.key, r.roadmaps.map((x) => x.title)]), [['cse', ['CSE overview']]])
  const cert = cards.find((c) => c.name === 'Certificate')!
  assert.equal(cert.top, null)
  assert.deepEqual(cert.rows.map((r) => r.roadmaps.map((x) => x.title)), [['Data certificate']])
})
