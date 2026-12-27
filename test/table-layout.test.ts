import assert from 'node:assert/strict'
import test from 'node:test'
import { columnWidths, tableGrid } from '../src/modules/guide/client/table-layout.ts'

test('正文收窄只缩放同一行，短行名与主图按实际需要收紧', () => {
  assert.deepEqual(columnWidths(592, [null, null, null, null]), [148, 148, 148, 148])
  assert.deepEqual(columnWidths(752, [38, null, null]), [38, 357, 357])
  assert.deepEqual(columnWidths(1080, [385, null]), [385, 695])
  assert.deepEqual(columnWidths(752, [385, null]), [376, 376])
  assert.deepEqual(columnWidths(752, [null, 900]), [376, 376])
})

test('全紧凑时可保留表外余宽，多个紧凑列按剩余空间逐步收紧', () => {
  assert.deepEqual(columnWidths(1080, [38, 385, 385]), [38, 385, 385])
  assert.deepEqual(columnWidths(590, [205, 80, null]), [205, 80, 305])
  assert.deepEqual(columnWidths(590, [null, 205, 80]), [305, 205, 80])
  assert.deepEqual(columnWidths(590, [40, 900, 900]), [40, 275, 275])
  assert.deepEqual(columnWidths(590, [60]), [60])
})

test('按展开的列定位，首行跨列、上一行占位与后续行释放不改变列号', () => {
  const cell = (colSpan = 1, rowSpan = 1) => ({ colSpan, rowSpan })
  const rows = [
    { cells: [cell(4)] },
    { cells: [cell(1, 2), cell(2, 3), cell()] },
    { cells: [cell()] },
    { cells: [cell(), cell()] },
    { cells: [cell(2), cell(2)] },
  ]
  const grid = tableGrid(rows)
  assert.equal(grid.width, 4)
  assert.deepEqual(grid.entries.map(entry => entry.start), [0, 0, 1, 3, 3, 0, 3, 0, 2])
})
