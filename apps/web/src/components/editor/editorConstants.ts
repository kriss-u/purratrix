import type { Guide, GuideBox } from './guides'
import type { SaveStatus } from './editorTypes'

/** How close (in screen pixels) a dragged step must be to line up before it snaps. */
export const SNAP_REACH_PX = 6
export const GUIDE_COLOR = '#f24e8f'
export const NO_GUIDES = { lines: [] as Guide[], boxes: [] as GuideBox[] }

export const DRAG_TYPE = 'application/x-ecm-palette'
export const STAGE_KEY = '__stage__'
/** Palette keys that start with this place the shared block with the id after it. */
export const BLOCK_KEY = 'block:'

export const HISTORY_LIMIT = 100
export const HISTORY_MERGE_MS = 500

export const AUTOSAVE_DELAY_MS = 1200

export const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes',
  saving: 'Saving',
  invalid: 'Fix the highlighted fields to save',
  conflict: 'Someone else changed this draft. Reload the page.',
  error: 'Could not save. Retrying on the next change.',
}

/**
 * The radius (in canvas units) of the circles at the ends of a selected connector. On screen it is RECONNECT_HANDLE_PX at 100% zoom,
 * bigger when zoomed in and smaller when zoomed out, but changing more slowly than the canvas itself so it stays easy to see and to grab.
 */
const RECONNECT_HANDLE_PX = 3
export const reconnectRadiusFor = (zoom: number) => Math.min(8, Math.max(2, RECONNECT_HANDLE_PX * Math.sqrt(zoom))) / zoom
