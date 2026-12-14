/**
 * Small stroke icons for the editor and the admin pages, so no icon package is needed. Each draws in the current text colour.
 *
 * @module
 */

import type { ReactNode } from 'react'

/** What an icon takes. */
export type IconProps = {
  /** Its width and height in pixels. 16 by default. */
  size?: number
}

function Svg({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  )
}

/** Edit. */
export const PencilIcon = ({ size }: IconProps) => (
  <Svg size={size}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </Svg>
)

/** Undo. */
export const UndoIcon = () => (
  <Svg>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </Svg>
)
/** Redo. */
export const RedoIcon = () => (
  <Svg>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0 0 12h3" />
  </Svg>
)
/** Undo a change of state: unpublish a roadmap, restore a category. */
export const RevertIcon = ({ size }: IconProps) => (
  <Svg size={size}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Svg>
)
/** Shrink-to-fit group: a frame with arrows pointing in from its sides, and evenly spaced rows inside. */
export const TidyGroupIcon = () => (
  <Svg>
    <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 2" />
    <path d="M8 9h8M8 12h8M8 15h8" />
  </Svg>
)
/** Snap to the grid. */
export const GridIcon = () => (
  <Svg>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
  </Svg>
)
/** Seeing something: an eye. Not used at the moment. */
export const EyeIcon = () => (
  <Svg>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
)
/** Back to the previous page. */
export const BackIcon = () => (
  <Svg>
    <path d="m15 18-6-6 6-6" />
  </Svg>
)
/** A drag handle: two columns of dots. Not used at the moment. */
export const GripIcon = () => (
  <Svg>
    <circle cx="9" cy="6" r="1" />
    <circle cx="15" cy="6" r="1" />
    <circle cx="9" cy="12" r="1" />
    <circle cx="15" cy="12" r="1" />
    <circle cx="9" cy="18" r="1" />
    <circle cx="15" cy="18" r="1" />
  </Svg>
)
/** The select tool. */
export const CursorIcon = () => (
  <Svg>
    <path d="M5 3l14 7-6 2-2 6L5 3Z" />
  </Svg>
)
/** The pan tool. */
export const HandIcon = () => (
  <Svg>
    <path d="M18 11V6a2 2 0 0 0-4 0v-1a2 2 0 0 0-4 0v1a2 2 0 0 0-4 0v8" />
    <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.7-2.4L3.4 16a2 2 0 0 1 3-2.6L8 15" />
  </Svg>
)
/** Opens a menu. */
export const ChevronDownIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m6 9 6 6 6-6" />
  </svg>
)
/** The Route connector, which follows the route between steps. */
export const RouteIcon = () => (
  <Svg>
    <circle cx="5" cy="5" r="2" />
    <circle cx="19" cy="19" r="2" />
    <path d="M7 5h6a3 3 0 0 1 3 3v3a3 3 0 0 0 3 3v0" />
    <path d="M16 11v5a3 3 0 0 0 3 3" />
  </Svg>
)
/** Format: lay the whole roadmap out again. */
export const ArrangeIcon = () => (
  <Svg>
    <rect x="3" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="3" width="7" height="5" rx="1" />
    <rect x="3" y="16" width="7" height="5" rx="1" />
    <rect x="14" y="16" width="7" height="5" rx="1" />
    <path d="M10 5.5h4M6.5 8v8M17.5 8v8" />
  </Svg>
)

/** Density icons for auto-arrange: three bars packed close, evenly spaced, and spread wide, each between two rules. */
export const CompactIcon = () => (
  <Svg>
    <path d="M4 3h16M4 21h16" />
    <rect x="6" y="7.5" width="12" height="2.5" rx="0.5" />
    <rect x="6" y="10.75" width="12" height="2.5" rx="0.5" />
    <rect x="6" y="14" width="12" height="2.5" rx="0.5" />
  </Svg>
)
/** The balanced density: bars evenly spaced. */
export const BalancedIcon = () => (
  <Svg>
    <path d="M4 3h16M4 21h16" />
    <rect x="6" y="6.5" width="12" height="2.5" rx="0.5" />
    <rect x="6" y="10.75" width="12" height="2.5" rx="0.5" />
    <rect x="6" y="15" width="12" height="2.5" rx="0.5" />
  </Svg>
)
/** The comfortable density: bars spread wide. */
export const ComfortableIcon = () => (
  <Svg>
    <path d="M4 3h16M4 21h16" />
    <rect x="6" y="5.5" width="12" height="2.5" rx="0.5" />
    <rect x="6" y="10.75" width="12" height="2.5" rx="0.5" />
    <rect x="6" y="16" width="12" height="2.5" rx="0.5" />
  </Svg>
)

/** Shrink a node to its text: a box with arrows pointing in on it. */
export const ShrinkNodeIcon = () => (
  <Svg>
    <rect x="7" y="9" width="10" height="6" rx="1.5" />
    <path d="M2 12h3M22 12h-3M12 2v4M12 22v-4" />
  </Svg>
)
/** Spread evenly: three boxes in a column with equal gaps. */
export const SpreadIcon = () => (
  <Svg>
    <rect x="6" y="2.5" width="12" height="4.5" rx="1" />
    <rect x="6" y="9.75" width="12" height="4.5" rx="1" />
    <rect x="6" y="17" width="12" height="4.5" rx="1" />
  </Svg>
)

/** Icons for the reader's map controls. */
export const PlusIcon = ({ size }: IconProps) => (
  <Svg size={size}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
/** Zoom out. */
export const MinusIcon = () => (
  <Svg>
    <path d="M5 12h14" />
  </Svg>
)
/** Fit the whole map: a frame's four corners with a box inside. */
export const FitIcon = () => (
  <Svg>
    <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
    <rect x="8" y="8" width="8" height="8" rx="1" />
  </Svg>
)
/** Go to the start: two chevrons pointing at a bar. */
export const FirstStepIcon = () => (
  <Svg>
    <path d="M5 5v14" />
    <path d="m18 17-5-5 5-5" />
    <path d="m12 17-5-5 5-5" />
  </Svg>
)
/** Previous step. */
export const PrevStepIcon = () => (
  <Svg>
    <path d="m15 18-6-6 6-6" />
  </Svg>
)
/** Next step. */
export const NextStepIcon = () => (
  <Svg>
    <path d="m9 18 6-6-6-6" />
  </Svg>
)
/** Go to the end: two chevrons pointing at a bar. */
export const LastStepIcon = () => (
  <Svg>
    <path d="M19 5v14" />
    <path d="m6 17 5-5-5-5" />
    <path d="m12 17 5-5-5-5" />
  </Svg>
)
/** The Key dates button on the map. */
export const CalendarIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </Svg>
)
/** Download the map. */
export const DownloadIcon = () => (
  <Svg>
    <path d="M12 3v12M8 11l4 4 4-4M4 21h16" />
  </Svg>
)
/** Enter full screen. */
export const FullscreenOnIcon = () => (
  <Svg>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </Svg>
)
/** Leave full screen. */
export const FullscreenOffIcon = () => (
  <Svg>
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </Svg>
)
/** The Dotted connector. */
export const DottedIcon = () => (
  <Svg>
    <circle cx="5" cy="18" r="2" />
    <circle cx="19" cy="6" r="2" />
    <path d="M7.5 16.5l1.2-1.2M11 13l1.2-1.2M14.5 9.5l1.2-1.2" strokeDasharray="0.1 3.4" />
  </Svg>
)
/** The connector for the route's start and end. */
export const EndsIcon = () => (
  <Svg>
    <path d="M12 3v10" strokeDasharray="2.5 2.5" />
    <rect x="7" y="14" width="10" height="6" rx="1.5" />
  </Svg>
)
/** The automatic connector, whose type is chosen from the two steps it joins. */
export const StepTypeLineIcon = () => (
  <Svg>
    <circle cx="5" cy="19" r="2" />
    <circle cx="19" cy="9" r="2" />
    <path d="M7 19h5a3 3 0 0 0 3-3v-4" strokeDasharray="3 3" />
    <path d="M18 2v4M16 4h4" />
  </Svg>
)

/** Filter a list. */
export const FilterIcon = ({ size }: IconProps) => <Svg size={size}><path d="M3 5h18l-7 8.5V20l-4-2v-4.5L3 5Z" /></Svg>
/** Search. */
export const SearchIcon = ({ size }: IconProps) => <Svg size={size}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
/** Close. */
export const CloseIcon = ({ size }: IconProps) => <Svg size={size}><path d="M18 6 6 18M6 6l12 12" /></Svg>
/** Edit a row. */
export const EditIcon = ({ size }: IconProps) => <Svg size={size}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></Svg>
/** Make a copy. */
export const CloneIcon = ({ size }: IconProps) => <Svg size={size}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></Svg>
/** Opens in a new tab. */
export const ExternalIcon = ({ size }: IconProps) => <Svg size={size}><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></Svg>
/** Open in the editor. */
export const OpenIcon = ({ size }: IconProps) => <Svg size={size}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></Svg>
/** Archive. */
export const ArchiveIcon = ({ size }: IconProps) => <Svg size={size}><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" /><path d="M10 12h4" /></Svg>
/** Go to something: an arrow pointing right, next to "View roadmap". */
export const CopyToIcon = ({ size }: IconProps) => <Svg size={size}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></Svg>
/** A column that can be sorted. */
export const SortIcon = ({ size }: IconProps) => <Svg size={size}><path d="m8 9 4-4 4 4" /><path d="m8 15 4 4 4-4" /></Svg>
/** Sorted ascending. */
export const SortAscIcon = ({ size }: IconProps) => <Svg size={size}><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></Svg>
/** Sorted descending. */
export const SortDescIcon = ({ size }: IconProps) => <Svg size={size}><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></Svg>
