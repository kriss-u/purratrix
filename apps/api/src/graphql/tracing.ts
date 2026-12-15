/**
 * A span for each GraphQL operation, named after it ("query AdminUsers"), with the database and Valkey calls it makes inside. OpenTelemetry's own GraphQL
 * instrumentation stops at graphql 16, and this is all of it that the site needs. Without the SDK running, the tracer does nothing.
 *
 * Only the operation's type and name, and its errors' codes, are recorded: never variables, which hold what people typed, nor error messages.
 *
 * @module
 */

import { SpanStatusCode, trace } from '@opentelemetry/api'
import { getOperationAST, type GraphQLError } from 'graphql'
import type { Plugin } from 'graphql-yoga'

const tracer = trace.getTracer('purratrix-graphql')

/** Wraps each execution in an active span, so the spans of the resolvers' own calls nest under the operation. */
export const graphqlTracing: Plugin = {
  onExecute({ args, executeFn, setExecuteFn }) {
    const op = getOperationAST(args.document, args.operationName)
    const type = op?.operation ?? 'unknown'
    const name = op?.name?.value
    setExecuteFn((execArgs) =>
      tracer.startActiveSpan(name ? `${type} ${name}` : type, { attributes: { 'graphql.operation.type': type, ...(name ? { 'graphql.operation.name': name } : {}) } }, async (span) => {
        try {
          const result = await executeFn(execArgs)
          const errors: readonly GraphQLError[] | undefined = 'errors' in result ? result.errors : undefined
          if (errors?.length) {
            const codes = [...new Set(errors.map((e) => String(e.extensions?.code ?? 'INTERNAL')))]
            span.setAttribute('graphql.error.codes', codes)
            span.setStatus({ code: SpanStatusCode.ERROR, message: codes.join(', ') })
          }
          return result
        } catch (error) {
          span.setStatus({ code: SpanStatusCode.ERROR, message: 'execution threw' })
          throw error
        } finally {
          span.end()
        }
      }),
    )
  },
}
