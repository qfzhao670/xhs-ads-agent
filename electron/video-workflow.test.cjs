const test = require('node:test')
const assert = require('node:assert/strict')
const { sanitizeShots } = require('./video-workflow.cjs')

const sources = [
  { id: 'A', name: 'A.mp4', duration: 3.2 },
  { id: 'B', name: 'B.mp4', duration: 11.5 },
]

test('video shots retain natural, unequal durations and editable metadata', () => {
  const shots = sanitizeShots([
    { id: 'first', sourceId: 'A', start: 0.2, end: 2.1, caption: '开场', locked: true },
    { id: 'second', sourceId: 'B', start: 1, end: 8.4, caption: '', locked: false },
  ], sources)
  assert.equal(shots.reduce((sum, shot) => sum + shot.end - shot.start, 0), 9.3)
  assert.equal(shots[0].locked, true)
  assert.equal(shots[1].end, 8.4)
})

test('video shots cannot reference absent footage or extend beyond its end', () => {
  assert.throws(() => sanitizeShots([{ sourceId: 'missing', start: 0, end: 2 }], sources), /不存在/)
  const [shot] = sanitizeShots([{ sourceId: 'A', start: 1, end: 99 }], sources)
  assert.equal(shot.end, 3.2)
})
