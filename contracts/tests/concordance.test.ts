import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { glob } from 'glob'
import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import path from 'path'

const ajv = new Ajv({ strict: false })
addFormats(ajv)

const SCHEMAS_DIR = path.resolve('schemas')
const schemaFiles = await glob('**/*.schema.json', { cwd: SCHEMAS_DIR })

describe('Contratos JSON Schema — auto-discovery', () => {
  for (const file of schemaFiles) {
    describe(file, () => {
      const schema = JSON.parse(readFileSync(path.join(SCHEMAS_DIR, file), 'utf-8'))
      const validate = ajv.compile(schema)

      it('compila sem erros', () => {
        expect(validate).toBeDefined()
      })

      it('rejeita objeto vazio quando há campos obrigatórios', () => {
        const required = schema.required ?? []
        if (required.length > 0) {
          const valid = validate({})
          expect(valid).toBe(false)
        }
      })
    })
  }
})

// Testes específicos por contrato
describe('import_job.v1', () => {
  const schema = JSON.parse(readFileSync(path.join(SCHEMAS_DIR, 'import_job.v1.schema.json'), 'utf-8'))
  const validate = ajv.compile(schema)

  it('aceita payload válido', () => {
    const valid = validate({
      scenario_id: '123e4567-e89b-12d3-a456-426614174000',
      idempotency_key: 'abc123',
      file_key: 'scenarios/123/history.csv',
      uploaded_by: '223e4567-e89b-12d3-a456-426614174001',
    })
    expect(valid).toBe(true)
  })

  it('rejeita sem idempotency_key', () => {
    const valid = validate({
      scenario_id: '123e4567-e89b-12d3-a456-426614174000',
      file_key: 'scenarios/123/history.csv',
      uploaded_by: '223e4567-e89b-12d3-a456-426614174001',
    })
    expect(valid).toBe(false)
  })

  it('rejeita scenario_id inválido (não é UUID)', () => {
    const valid = validate({
      scenario_id: 'nao-e-uuid',
      idempotency_key: 'abc123',
      file_key: 'scenarios/123/history.csv',
      uploaded_by: '223e4567-e89b-12d3-a456-426614174001',
    })
    expect(valid).toBe(false)
  })
})

describe('forecast_job.v1', () => {
  const schema = JSON.parse(readFileSync(path.join(SCHEMAS_DIR, 'forecast_job.v1.schema.json'), 'utf-8'))
  const validate = ajv.compile(schema)

  it('aceita payload válido', () => {
    const valid = validate({
      scenario_id: '123e4567-e89b-12d3-a456-426614174000',
      idempotency_key: 'abc456',
      triggered_by: '323e4567-e89b-12d3-a456-426614174002',
    })
    expect(valid).toBe(true)
  })

  it('rejeita sem triggered_by', () => {
    const valid = validate({
      scenario_id: '123e4567-e89b-12d3-a456-426614174000',
      idempotency_key: 'abc456',
    })
    expect(valid).toBe(false)
  })
})
