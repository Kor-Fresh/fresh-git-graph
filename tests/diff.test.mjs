import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseDiff,pairDiff} from '../src/components/diff.js'

test('여러 묶음, 빈 줄, 개행 없음 표시와 실제 행 번호',()=>{
  const rows=parseDiff('--- a/a\n+++ b/a\n@@ -7,3 +10,2 @@\n \n-old\n-gone\n+new\n\\ No newline at end of file\n@@ -41 +77 @@\n line\n')
  assert.deepEqual(rows.map(r=>[r.old??null,r.next??null]),[[null,null],[null,null],[null,null],[7,10],[8,null],[9,null],[null,11],[null,null],[41,77]])
  assert.match(rows[6].note,/No newline/)
  const pairs=pairDiff(rows)
  assert.equal(pairs[4][1].next,11)
  assert.equal(pairs[5][1],undefined)
  assert.equal(pairs.at(-1)[1].next,77)
})
test('새 파일과 삭제 파일, 긴 줄, 바이너리에는 가짜 번호를 만들지 않는다',()=>{
  const added=pairDiff(parseDiff('@@ -0,0 +1,2 @@\n+\n+'+'x'.repeat(250000)))
  assert.equal(added[1][0],undefined)
  assert.equal(added[2][1].next,2)
  assert.equal(added[2][1].line.length,250001)
  const removed=pairDiff(parseDiff('@@ -2 +0,0 @@\n-deleted\n'))
  assert.equal(removed[1][0].old,2)
  assert.equal(removed[1][1],undefined)
  assert.deepEqual(parseDiff('Binary files a/a and b/a differ\n').map(r=>r.kind),['meta'])
})
