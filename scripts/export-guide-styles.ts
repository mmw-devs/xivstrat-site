import { mkdirSync, writeFileSync } from 'node:fs'
import { guideStyleContract } from '../src/modules/guide/style-library.ts'

const directory = new URL('../contracts/', import.meta.url)
mkdirSync(directory, { recursive: true })
writeFileSync(new URL('guide-styles.json', directory), JSON.stringify(guideStyleContract, null, 2) + '\n')
