import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getNamedType, isInputObjectType, isInterfaceType, isObjectType } from 'graphql'
import { schema } from './schema.ts'

test('no field or argument uses the built-in ID scalar: ids must be PublicID so raw UUIDs never leave the API', () => {
  const offenders: string[] = []
  for (const type of Object.values(schema.getTypeMap())) {
    if (type.name.startsWith('__')) continue
    if (isObjectType(type) || isInterfaceType(type)) {
      for (const field of Object.values(type.getFields())) {
        if (getNamedType(field.type).name === 'ID') offenders.push(`${type.name}.${field.name}`)
        for (const arg of field.args) if (getNamedType(arg.type).name === 'ID') offenders.push(`${type.name}.${field.name}(${arg.name})`)
      }
    }
    if (isInputObjectType(type)) for (const field of Object.values(type.getFields())) if (getNamedType(field.type).name === 'ID') offenders.push(`${type.name}.${field.name}`)
  }
  assert.deepEqual(offenders, [])
})
