// @ts-check
import { Comment, Converter, ReflectionKind } from 'typedoc'

/**
 * Documents the members of the value maps Zod builds for `z.enum([...])` (`{ days: 'days', weeks: 'weeks' }`). TypeDoc lists them as properties of
 * each schema, but they have no source of their own to write a comment on: each is just one of the values the enum allows, so that is what it says.
 *
 * @param {import('typedoc').Application} app
 */
export function load(app) {
  const seen = new Set()

  /** Finds the object types inside a type (`{ ... }`, also inside arrays, unions and generics) and visits their members. @param {unknown} t */
  const inType = (t) => {
    if (!t || typeof t !== 'object' || seen.has(t)) return
    seen.add(t)
    const type = /** @type {{ type?: string, declaration?: import('typedoc').Reflection }} */ (t)
    if (type.type === 'reflection' && type.declaration) return visit(type.declaration)
    for (const v of Object.values(t)) {
      if (Array.isArray(v)) v.forEach(inType)
      else if (v && typeof v === 'object' && 'type' in v) inType(v)
    }
  }

  /** @param {import('typedoc').Reflection} r */
  const visit = (r) => {
    if (seen.has(r)) return
    seen.add(r)
    const d = /** @type {import('typedoc').DeclarationReflection} */ (r)
    inType(d.type)
    if (r.kindOf(ReflectionKind.Property) && !r.comment && !d.sources?.length && d.type?.type === 'literal' && d.type.value === r.name) {
      r.comment = new Comment([{ kind: 'text', text: `The value \`${r.name}\`, one of the values this field allows.` }])
    }
    r.traverse((child) => {
      visit(child)
    })
  }

  // Last, so the members typedoc-plugin-zod creates as it rewrites schemas are there too. Some are nested in types rather than registered, so the
  // whole tree is walked, types included.
  app.converter.on(Converter.EVENT_RESOLVE_END, (context) => visit(context.project), -1000)
}
