/**
 * Terms, periods, kinds of deadline and schedules, gathered in one place for the rest of the API.
 *
 * @module
 */

export { setDeadlinesLocked, roadmapTermDates, setRoadmapTerm, setTermDate, loadTerm, termOf, writeTermDates } from './terms/roadmapTerm.ts'
export { loadDeadlineTypes, listDeadlineTypes, saveDeadlineType, archiveDeadlineType } from './terms/deadlineTypes.ts'
export { listPeriods, activePeriod, savePeriod, reorderPeriods, archivePeriod } from './terms/periods.ts'
export type { EffectiveSchedule, PassedSchedule, ScheduleInput, ScheduleListing } from './terms/schedules.ts'
export { listSchedules, saveSchedule, copySchedule, setScheduleRule, deleteSchedule, categorySchedule, roadmapSchedule, setCategorySchedule, scheduleRules, deadlinesMissing } from './terms/schedules.ts'
