/**
 * graph-core: the document schema, the compiler, conditions, deadlines, outlines and the SVG renderer. The API and the web app both use it, so a
 * roadmap is checked, compiled and drawn the same way everywhere.
 *
 * @module
 */

export * from './conditions.ts'
export * from './personalize.ts'
export * from './status.ts'
export * from './schema.ts'
export * from './compile.ts'
export * from './render/index.ts'
export * from './markers.ts'
export * from './route.ts'
export * from './terms.ts'
export * from './labels.ts'
export { arrangeItems, type ArrangeItem, type ArrangeLink } from './arrange.ts'
export type { Box, Point, Side, Sides, Size } from './geometry.ts'
export * from './density.ts'
export * from './links.ts'
export * from './linkOps.ts'
export * from './shortcuts.ts'
export { OutlineCite, OutlineDue, TaskOutline, StepOutline, RoadmapOutline, outlineToDoc, outlineCitations, bucketDoc, taskGroup, sized, type BucketItemOutline, type ContentFields, type LinkFields, type NodeCitation, type OutlineCiteT, type OutlineDueT, type Imported } from './outline.ts'
export { EditError, addStep, addTask, describeDoc, docChanges, moveStep, removeStep, removeTask, routeSteps, setStage, stepTypes, taskTypes, updateItem, type DocChanges, type StageChange, type EditContext, type Edited, type ItemFields, type NewStepFields, type NewTaskFields } from './revise.ts'
export { daysUntil, isTimeZone, localDate, localHour } from './time.ts'
export { DUE_UNITS, RelativeDue, addToDate, dueLabel, dueSentence, personalDeadlines, withPersonalDeadlines, type DueUnit, type PersonalDates, type RelativeDueT } from './due.ts'
