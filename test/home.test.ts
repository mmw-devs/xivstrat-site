import test from 'node:test'
import assert from 'node:assert/strict'
import { macroText } from '../src/modules/guide/macro.ts'

test('只替换行首独立频道命令并保留空行、缩进与字面文字', () => {
  const lines = ['  /p MT  ST', '', '/e\t{D3}', '/echo /p', '/wait 1', '/e']
  assert.equal(macroText(lines, 'e'), '  /e MT  ST\n\n/e\t{D3}\n/echo /p\n/wait 1\n/e')
  assert.equal(macroText(lines, 'p'), '  /p MT  ST\n\n/p\t{D3}\n/echo /p\n/wait 1\n/p')
  assert.equal(macroText(Array(16).fill('/p'), 'e').split('\n').length, 16)
  assert.equal(lines[0], '  /p MT  ST')
})
