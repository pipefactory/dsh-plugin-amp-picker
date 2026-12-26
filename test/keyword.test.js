import test from 'node:test'
import assert from 'node:assert/strict'
import { foldKeyword, matchRanges } from '../lib/keyword.js'

test('foldKeyword is literal and locale-independent', () => {
  assert.equal(foldKeyword('AMP-Picker.MD'), 'amp-picker.md')
  assert.equal(foldKeyword('İSTANBUL'), 'i\u0307stanbul')
  assert.equal(foldKeyword('ΟΣ.txt'), 'οσ.txt', 'folding is per code point, not context-sensitive final sigma')
  assert.equal(foldKeyword(null), '')
  assert.equal(foldKeyword(undefined), '')
})

test('matchRanges finds literal case-insensitive spans in the original text', () => {
  assert.deepEqual(matchRanges('AMP-Picker.md', 'pick'), [{ start: 4, end: 8 }])
  assert.deepEqual(matchRanges('年度报告-报告.md', '报告'), [
    { start: 2, end: 4 },
    { start: 5, end: 7 },
  ])
  assert.deepEqual(matchRanges('a+b(1).txt', 'b(1)'), [{ start: 2, end: 6 }])
  assert.deepEqual(matchRanges('no-regex-here.txt', '[a-z]+'), [])
  assert.deepEqual(matchRanges('pick-one-PICK-two', 'pick'), [
    { start: 0, end: 4 },
    { start: 9, end: 13 },
  ])
  assert.deepEqual(matchRanges('pick', ''), [])
  assert.deepEqual(matchRanges('pick', 'zzz'), [])
})

test('matchRanges merges adjacent or overlapping folded hits', () => {
  assert.deepEqual(matchRanges('aaaa', 'aa'), [{ start: 0, end: 4 }])
  assert.deepEqual(matchRanges('ababab', 'aba'), [{ start: 0, end: 3 }])
  assert.deepEqual(matchRanges('aaa', 'aa'), [{ start: 0, end: 2 }])
})

test('matchRanges maps expanded lowercase characters back to source characters', () => {
  assert.deepEqual(matchRanges('İstanbul.txt', 'i'), [{ start: 0, end: 1 }])
  assert.deepEqual(matchRanges('İstanbul.txt', 'i\u0307s'), [{ start: 0, end: 2 }])
  assert.deepEqual(matchRanges('İi', 'i'), [{ start: 0, end: 2 }])
  assert.deepEqual(matchRanges('i\u0307', '\u0307'), [{ start: 1, end: 2 }])
  assert.deepEqual(matchRanges('😀Pick😀.txt', 'pick'), [{ start: 2, end: 6 }])
  assert.deepEqual(matchRanges('ΟΣ.txt', 'Σ'), [{ start: 1, end: 2 }])
  assert.deepEqual(matchRanges('ẞeta.ß.txt', 'ß'), [
    { start: 0, end: 1 },
    { start: 5, end: 6 },
  ])
})
