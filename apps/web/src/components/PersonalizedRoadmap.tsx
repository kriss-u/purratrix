'use client'

import { useMutation } from '@apollo/client/react'
import { Flex } from '@chakra-ui/react'
import { cleanAnswers, facetsUsed, isStepStatus, isTrackable, leaveOutSteps, progressCounts, routeOrder, stepsDone, stepsNotForMe, type StepStatus, type Answers, type AttributeSource, type CompiledGraph, type Registry } from '@purratrix/graph-core'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnswersControls } from '@/components/AnswersControls'
import { AppliesToMe } from '@/components/AppliesToMe'
import { ProgressCard } from '@/components/ProgressCard'
import { StepStatusPanel } from '@/components/StepStatusPanel'
import { RoadmapGraphPanel } from '@/components/RoadmapGraphPanel'
import { graphql } from '@/gql'
import { relayoutGraph } from '@/lib/relayout'

const SaveAnswersMutation = graphql(`
  mutation SaveAnswers($answers: JSON!) {
    saveAnswers(answers: $answers) {
      answers
    }
  }
`)

const FollowMutation = graphql(`
  mutation FollowRoadmap($roadmapId: PublicID!) {
    followRoadmap(roadmapId: $roadmapId) {
      roadmapId
      hideInapplicable
    }
  }
`)

const HideMutation = graphql(`
  mutation SetHideInapplicable($roadmapId: PublicID!, $hide: Boolean!) {
    setHideInapplicable(roadmapId: $roadmapId, hide: $hide) {
      roadmapId
      hideInapplicable
    }
  }
`)

const SetStatusMutation = graphql(`
  mutation SetStepStatus($roadmapId: PublicID!, $nodeId: String!, $status: String) {
    setStepStatus(roadmapId: $roadmapId, nodeId: $nodeId, status: $status) {
      roadmapId
      progress
    }
  }
`)

/** What the server sends as the student's marks, as a map of only the marks that are valid. */
function toMarks(raw: unknown): Map<string, StepStatus> {
  return new Map(Object.entries((raw ?? {}) as Record<string, unknown>).filter((e): e is [string, StepStatus] => isStepStatus(e[1])))
}

export type PersonalViewer = { answers: Answers; sources?: Record<string, AttributeSource> } | null

/**
 * The roadmap graph for one reader. Nothing is asked up front: a step that depends on who the student is asks right in its drawer ("Does this apply to
 * me?"), the answer is saved to their profile, and steps that are not for them are drawn faded (or left out, if they choose) at once. A visitor who is
 * not signed in can answer too, for this visit only.
 */
export function PersonalizedRoadmap({ graph, registry, title, viewer, heading, roadmapId, personal }: { graph: CompiledGraph; registry: Registry; title: string; viewer: PersonalViewer; heading: React.ReactNode; roadmapId?: string; personal: { hideInapplicable: boolean; progress?: unknown } | null }) {
  const path = usePathname()
  const isStudent = !!viewer
  const [answers, setAnswers] = useState<Answers>(viewer?.answers ?? {})
  // The student's own copy of this roadmap. It is made by "Personalize this roadmap", and also by the first answer or hide choice, so nothing is lost.
  const [following, setFollowing] = useState(!!personal)
  const [onlyMine, setOnlyMine] = useState(personal?.hideInapplicable ?? false)
  const [save, { loading, error }] = useMutation(SaveAnswersMutation)
  const [followMutation] = useMutation(FollowMutation)
  const [statusMutation, { loading: marking }] = useMutation(SetStatusMutation)
  const [marks, setMarks] = useState(() => toMarks(personal?.progress))
  const [hideMutation] = useMutation(HideMutation)

  const attributes = useMemo(() => registry.attributes ?? {}, [registry])
  // A signed in person answers only their own questions; what an admin or their sign-in set is shown, not asked. A visitor may try any answer for this visit.
  const locked = useMemo(() => new Set(isStudent ? Object.keys(attributes).filter((k) => (attributes[k]!.source ?? 'self') !== 'self') : []), [isStudent, attributes])
  const used = useMemo(() => facetsUsed(graph.nodes.map((n) => n.condition), attributes), [graph, attributes])
  const answeredHere = used.filter((f) => answers[f] !== undefined)
  const notForMe = useMemo(() => stepsNotForMe(graph, answers), [graph, answers])
  // "Hide completed steps" is the reader's own view, so it is kept in this browser for each roadmap, not on their profile.
  const hideKey = `purratrix:hide-done:${roadmapId ?? title}`
  const [hideDone, setHideDone] = useState(false)
  useEffect(() => {
    try {
      setHideDone(window.localStorage.getItem(hideKey) === '1')
    } catch {
      // No storage (a private window, blocked site data): the switch just starts off.
    }
  }, [hideKey])
  const chooseHideDone = useCallback(
    (hide: boolean) => {
      setHideDone(hide)
      try {
        window.localStorage.setItem(hideKey, hide ? '1' : '0')
      } catch {
        // Not remembered, but it still works for this visit.
      }
    },
    [hideKey],
  )
  const done = useMemo(() => (hideDone && isStudent ? stepsDone(graph, marks) : new Set<string>()), [hideDone, isStudent, graph, marks])
  const hiding = onlyMine && notForMe.size > 0
  const out = useMemo(() => new Set([...(hiding ? notForMe : []), ...done]), [hiding, notForMe, done])
  // Hiding is not a gap in the map: the steps are taken out, the route is joined up, and everything is laid out and routed again, the way the editor's
  // auto format does. Readers never edit the map; this happens by itself.
  // If that would leave nothing (every step done), the whole map stays rather than an empty one.
  const shown = useMemo(() => {
    if (!out.size) return graph
    const left = leaveOutSteps(graph, out)
    return left.nodes.length ? relayoutGraph(left, registry, 'balanced') : graph
  }, [out, graph, registry])
  // The steps in progress that are on the map, in the order they come along the route, for the progress panel's "go to" button.
  const inProgress = useMemo(() => {
    const order = routeOrder(graph)
    const onMap = new Set(shown.nodes.map((n) => n.id))
    return [...marks].filter(([id, st]) => st === 'in_progress' && onMap.has(id)).map(([id]) => id).sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity))
  }, [graph, shown, marks])
  const view = useMemo(() => (notForMe.size && !hiding) || marks.size ? { dim: notForMe.size && !hiding ? notForMe : undefined, status: marks } : undefined, [notForMe, hiding, marks])
  const counts = useMemo(() => progressCounts(graph, registry, marks, notForMe), [graph, registry, marks, notForMe])

  // Marking a step starts tracking: the student's own copy of the roadmap is made by the first mark, so there is nothing to set up first.
  const mark = useCallback(
    (nodeId: string, status: StepStatus | null) => {
      if (!isStudent || !roadmapId) return
      const before = marks
      setFollowing(true)
      setMarks((prev) => {
        const next = new Map(prev)
        if (status) next.set(nodeId, status)
        else next.delete(nodeId)
        return next
      })
      void statusMutation({ variables: { roadmapId, nodeId, status } })
        .then((r) => r.data && setMarks(toMarks(r.data.setStepStatus.progress)))
        .catch(() => setMarks(before))
    },
    [isStudent, roadmapId, marks, statusMutation],
  )

  const follow = useCallback(() => {
    if (!isStudent || !roadmapId || following) return
    setFollowing(true)
    void followMutation({ variables: { roadmapId } }).catch(() => setFollowing(false))
  }, [isStudent, roadmapId, following, followMutation])

  const chooseHide = useCallback(
    (hide: boolean) => {
      setOnlyMine(hide)
      if (!isStudent || !roadmapId) return
      setFollowing(true)
      void hideMutation({ variables: { roadmapId, hide } }).catch(() => setOnlyMine(!hide))
    },
    [isStudent, roadmapId, hideMutation],
  )

  const answer = useCallback(
    async (facet: string, value: string) => {
      if (!isStudent) {
        setAnswers((prev) => cleanAnswers({ ...prev, [facet]: value }, attributes))
        return
      }
      const result = await save({ variables: { answers: { [facet]: value } } }).catch(() => null)
      if (result?.data) {
        setAnswers(result.data.saveAnswers.answers as Answers)
        follow()
      }
    },
    [isStudent, save, follow, attributes],
  )

  // Hovering any step a student can do (not groups or notes) offers the same three marks as the drawer.
  const statusMenu = useMemo(
    () => (isStudent && roadmapId ? { enabled: (n: { typeKey: string }) => isTrackable(registry.nodes[n.typeKey]), marks, onMark: mark } : undefined),
    [isStudent, roadmapId, registry, marks, mark],
  )

  const signInHref = `/signin?next=${encodeURIComponent(path)}`
  const stepExtra = useCallback(
    (node: Parameters<typeof AppliesToMe>[0]['node']) => (
      <>
        <AppliesToMe node={node} attributes={attributes} locked={locked} answers={answers} signedIn={isStudent} signInHref={signInHref} busy={loading} onAnswer={answer} />
        {isTrackable(registry.nodes[node.typeKey]) && (
          <StepStatusPanel status={marks.get(node.id)} canTrack={isStudent && !!roadmapId} signInHref={signInHref} busy={marking} onChange={(s) => mark(node.id, s)} />
        )}
      </>
    ),
    [answers, attributes, locked, isStudent, signInHref, loading, answer, registry, marks, marking, mark, roadmapId],
  )

  const controls = (
    <AnswersControls
      used={used}
      attributes={attributes}
      locked={locked}
      answers={answers}
      busy={loading}
      failed={!!error}
      hidden={notForMe.size}
      onlyMine={onlyMine}
      showSignIn={!viewer}
      signInHref={signInHref}
      following={following}
      onFollow={follow}
      onOnlyMine={chooseHide}
      onAnswer={answer}
      hideDone={isStudent && following ? { checked: hideDone, count: counts.done, onChange: chooseHideDone } : undefined}
    />
  )

  return (
    <>
      {/* The title row and the reader's answers share one line, so personalizing takes no room of its own. */}
      <Flex align="center" justify="space-between" gap="4" wrap="wrap" px="4" py="3">
        {heading}
        {controls}
      </Flex>
      <RoadmapGraphPanel graph={shown} registry={registry} view={view} statusMenu={statusMenu} mapPanel={isStudent && following ? (map) => <ProgressCard counts={counts} inProgress={inProgress} map={map} /> : undefined} stepExtra={stepExtra} title={title} />
    </>
  )
}
