/**
 * Constants the editor's parts share.
 *
 * @module
 */

import type { DragGuides } from './hooks/useDragFeedback'
import type { SaveStatus } from './editorTypes'

/** How close (in screen pixels) a dragged step must be to line up before it snaps. */
export const SNAP_REACH_PX = 6
/** The colour of the smart guides, chosen to stand apart from every node colour. */
export const GUIDE_COLOR = '#f24e8f'
/** No guides to draw. */
export const NO_GUIDES: DragGuides = { lines: [], boxes: [] }

/** The drag data type of a palette item, so the canvas accepts only those. */
export const DRAG_TYPE = 'application/x-purratrix-palette'
/** The palette key that adds a stage, which is not a node type. */
export const STAGE_KEY = '__stage__'

/** The most undo steps kept. */
export const HISTORY_LIMIT = 100
/** Changes closer together than this, in milliseconds, are one undo step, so a drag or a run of typing undoes at once. */
export const HISTORY_MERGE_MS = 500

/** How long after the last change the draft is saved, in milliseconds. */
export const AUTOSAVE_DELAY_MS = 1200

/** What the header says for each save status. */
export const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes',
  saving: 'Saving',
  invalid: 'Fix the highlighted fields to save',
  conflict: 'Someone else changed this draft. Reload the page.',
  error: 'Could not save. Retrying on the next change.',
}

/** A selected connector's end circles at 100% zoom, in screen pixels. */
const RECONNECT_HANDLE_PX = 3
/**
 * The radius (in canvas units) of the circles at the ends of a selected connector. On screen it is RECONNECT_HANDLE_PX at 100% zoom,
 * bigger when zoomed in and smaller when zoomed out, but changing more slowly than the canvas itself so it stays easy to see and to grab.
 */
export const reconnectRadiusFor = (zoom: number): number => Math.min(8, Math.max(2, RECONNECT_HANDLE_PX * Math.sqrt(zoom))) / zoom
