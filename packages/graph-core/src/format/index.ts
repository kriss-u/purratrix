/**
 * The editor's Format code: turning a document into canvas nodes and back, laying steps out, routing connectors, and `formatDoc`, which the server
 * runs to lay out what the assistant drafts.
 *
 * @module
 */

// The editor's Format code, which needs no browser: converting a document to and from the canvas's nodes and connectors, laying them out, and routing
// connectors. The editor and the server share it, so a draft the server lays out looks as if an editor had pressed Format.
export * from './convert/index.ts'
export * from './layout/index.ts'
export * from './arrange/index.ts'
export { formatDoc, type FormatMode } from './formatDoc.ts'
