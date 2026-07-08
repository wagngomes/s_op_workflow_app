import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { glob } from 'glob'
import { parseSchema } from 'json-schema-to-zod'
import path from 'path'

const SCHEMAS_DIR = path.resolve('schemas')
const ZOD_OUT_DIR = path.resolve('generated/zod')
const PYDANTIC_OUT_DIR = path.resolve('generated/pydantic')

mkdirSync(ZOD_OUT_DIR, { recursive: true })
mkdirSync(PYDANTIC_OUT_DIR, { recursive: true })

const schemaFiles = await glob('**/*.schema.json', { cwd: SCHEMAS_DIR })

for (const file of schemaFiles) {
  const schemaPath = path.join(SCHEMAS_DIR, file)
  const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
  const baseName = path.basename(file, '.schema.json').replace(/\./g, '_')

  // Gera Zod
  const zodCode = parseSchema(schema)
  const zodFile = path.join(ZOD_OUT_DIR, `${baseName}.ts`)
  writeFileSync(
    zodFile,
    `// Auto-generated from ${file} — não editar manualmente\nimport { z } from 'zod'\n\nexport const schema = ${zodCode}\nexport type Schema = z.infer<typeof schema>\n`,
  )
  console.log(`✓ Zod  → ${zodFile}`)

  // Placeholder para pydantic (gerado via datamodel-code-generator no CI)
  const pydanticFile = path.join(PYDANTIC_OUT_DIR, `${baseName}.py`)
  writeFileSync(
    pydanticFile,
    `# Auto-generated from ${file} — não editar manualmente\n# Execute: datamodel-codegen --input schemas/${file} --output generated/pydantic/${baseName}.py\n`,
  )
  console.log(`✓ pydantic placeholder → ${pydanticFile}`)
}

console.log(`\nGerados ${schemaFiles.length} contrato(s).`)
