import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import activate from '../src/worker.mjs'
import {layout} from '../src/components/lanes.js'
import {repository} from '../src/utils/git.mjs'

function fixture(t){
  const base=mkdtempSync(join(tmpdir(),'fresh-graph-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const path=join(base,'repo')
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^GIT_/i.test(key)))
  const git=(...args)=>execFileSync('git',args,{cwd:path,env,encoding:'utf8',windowsHide:true}).trim()
  execFileSync('git',['init','-q','-b','main',path],{env,windowsHide:true})
  for(const [key,fallback] of [['user.name','Demo'],['user.email','demo@example.invalid']]){
    const identity=execFileSync('git',['config','--default',fallback,'--get',key],{env,encoding:'utf8',windowsHide:true}).trim()
    git('config',key,identity)
  }
  git('config','commit.gpgsign','false')
  const file=join(path,'한 글.txt')
  function add(value){
    writeFileSync(file,value)
    git('add','--','한 글.txt')
    git('commit','-qm','feat:: '+value)
  }
  add('첫째')
  const workspace={id:'test',hostId:'local',path}
  let call
  activate({panels:{handle:(_,f)=>{call=f}},host:{call:async method=>method==='workspace.list'?{workspaces:[workspace]}:{workspaceId:'test'}}})
  const load=async options=>{
    const response=await call({type:'load',...options})
    assert.deepEqual(JSON.parse(JSON.stringify(response)),response)
    return response
  }
  const apply=token=>call({type:'apply',token})
  async function prepare(action,params={}){
    const s=await load()
    assert.equal(s.error,undefined)
    return call({type:'prepare',action,stamp:s.stamp,oid:s.head,...params})
  }
  async function change(action,params){
    const ticket=await prepare(action,params)
    assert.equal(ticket.error,undefined)
    const result=await apply(ticket.token)
    assert.ok(result.done,result.error)
    return ticket
  }
  return {git,add,file,call,load,apply,prepare,change,workspace,env}
}

test('워커는 저장소에서 설정한 Git 작성자와 커미터를 사용한다',async t=>{
  const {git,workspace}=fixture(t)
  git('config','user.name','Demo')
  git('config','user.email','demo@example.invalid')
  const repo=await repository({host:{call:async method=>method==='workspace.list'?{workspaces:[workspace]}:{workspaceId:workspace.id}}})
  for(const key of ['GIT_AUTHOR_IDENT','GIT_COMMITTER_IDENT']){
    assert.match(await repo.git('var',key),/^Demo <demo@example\.invalid>/)
  }
})

test('로그와 루트 diff, 패치, 파일 조회 및 원격 작업공간 거부',async t=>{
  const {load,workspace,call}=fixture(t)
  const s=await load()
  assert.equal(s.rows[0].title,'feat:: 첫째')
  const inspect=async(mode,file)=>(await call({type:'inspect',stamp:s.stamp,oid:s.head,mode,file})).data
  assert.deepEqual(await inspect('commit'),['한 글.txt'])
  assert.match(await inspect('commit','한 글.txt'),/\+첫째/)
  assert.match(await inspect('patch'),/diff --git/)
  assert.equal(await inspect('blob','한 글.txt'),'첫째')
  workspace.hostId='ssh:test'
  assert.match((await load()).error,/로컬/)
})

test('입력 검증과 승인 토큰 재사용, 변경 및 충돌 보호',async t=>{
  const {prepare,apply,change,file,git}=fixture(t)
  for(const value of ['-f','a..b','a;touch','../x']) assert.ok((await prepare('branch',{value})).error)
  const ticket=await change('branch',{value:'feature/test'})
  assert.ok((await apply(ticket.token)).error)
  const pending=await prepare('tag',{value:'before'})
  writeFileSync(file,'새 내용')
  assert.match((await apply(pending.token)).error,/변경/)
  assert.match((await prepare('undo')).error,/정리/)
  assert.equal(git('tag'),'')
  git('add','.')
  const commit=await prepare('commit',{value:'feat:: 변경'})
  writeFileSync(file,'교체')
  git('add','.')
  assert.match((await apply(commit.token)).error,/변경/)
  await change('commit',{value:'feat:: 변경'})
  await change('amend',{value:'feat:: 수정'})
  assert.equal(git('log','-1','--format=%s'),'feat:: 수정')
  await change('undo')
  assert.ok(git('diff','--cached','--name-only'))
})

test('워커에서 브랜치 전환, 병합 충돌과 중단, 타 워크트리 보호',async t=>{
  const {git,change,prepare,add,load}=fixture(t)
  await change('branch',{value:'side'})
  await change('switch',{key:'refs/heads/side'})
  add('side')
  const oid=git('rev-parse','HEAD')
  git('switch','-q','main')
  add('main')
  const ticket=await prepare('merge',{oid})
  assert.ok(ticket.token,ticket.error)
  await assert.rejects(change('merge',{oid}),/실패/)
  assert.equal((await load()).op,'MERGE_HEAD')
  assert.match((await prepare('revert')).error,/진행/)
  await change('abort')
  assert.equal(git('status','--porcelain'),'')
  await change('worktree',{value:'linked'})
  assert.match((await prepare('delete',{key:'refs/heads/linked'})).error,/워크트리/)
})

test('선형 커밋 삭제와 리베이스 및 외부 연결 없는 풀·조회 준비',async t=>{
  const {git,add,file,prepare,change,load}=fixture(t)
  const base=git('rev-parse','HEAD')
  add('삭제 대상')
  const drop=git('rev-parse','HEAD')
  writeFileSync(file+'.new','독립 변경')
  git('add','.')
  git('commit','-qm','feat:: 독립 변경')
  await change('drop',{oid:drop})
  assert.equal(git('rev-parse','HEAD^'),base)
  await change('rebase',{oid:base})
  git('remote','add','origin','git@github.com:example/test.git')
  git('update-ref','refs/remotes/origin/main',base)
  const params={key:'refs/remotes/origin/main',oid:base}
  assert.match((await prepare('pullRebase',params)).command,/--rebase/)
  assert.match((await prepare('pullMerge',params)).command,/--no-rebase/)
  assert.match((await prepare('checks')).summary,/example\/test/)
  assert.equal((await load()).github,'https://github.com/example/test')
  assert.match((await prepare('push')).error,/HTTPS/)
  git('remote','set-url','origin','https://github.com/example/test.git')
  const ticket=await prepare('push')
  assert.ok(ticket.command,ticket.error)
  assert.match(ticket.command,/:refs\/heads\/main/)
  git('config','remote.origin.mirror','true')
  assert.match((await prepare('push')).error,/미러/)
})

test('체리픽과 리버트, 태그, 삭제, 스쿼시 병합',async t=>{
  const {git,add,change}=fixture(t)
  await change('branch',{value:'old'})
  await change('delete',{key:'refs/heads/old'})
  await change('tag',{value:'v1'})
  git('switch','-q','-c','side')
  add('side')
  const oid=git('rev-parse','HEAD')
  git('switch','-q','main')
  await change('pick',{oid})
  await change('revert')
  git('switch','-q','-c','combine','v1')
  await change('squash',{oid})
  assert.equal(git('status','--porcelain').length>0,true)
})

test('연속 병합에서 두 부모를 보존하고 다음 분기 전에 열을 회수한다',async t=>{
  const {git,load,env}=fixture(t)
  const tree=git('rev-parse','HEAD^{tree}')
  let main=git('rev-parse','HEAD'), side=main
  for(let i=0;i<12;i++){
    env.GIT_COMMITTER_DATE=(1700000000+i*2)+' +0000'
    side=git('commit-tree',tree,'-p',side,'-m','feat:: side '+i)
    env.GIT_COMMITTER_DATE=(1700000001+i*2)+' +0000'
    main=git('commit-tree',tree,'-p',main,'-p',side,'-m','feat:: merge '+i)
  }
  git('update-ref','refs/heads/main',main)
  const {rows}=await load()
  assert.equal(rows.filter(r=>r.parents.length===2).length,12)
  const graph=layout(rows)
  assert.ok(Math.max(...graph.map(g=>g.width))<=3)
  assert.equal(graph.at(-1).width,1)
  const sparse=layout([rows[0],rows.at(-1)])
  assert.deepEqual(sparse[0].edges,[])
  assert.equal(sparse[1].incoming,false)
})

test('강조 구간이 병합과 분기 경계에서 끊기고 같은 열의 다른 선을 제외한다',()=>{
  const rows=[['a','b'],['b','c','d'],['c','e'],['d','e'],['e','f'],['f'],['g','h'],['h']]
  const [a,b,c,d,e,f,g]=layout(rows.map(([oid,...parents])=>({oid,parents})))
  assert.deepEqual(a.outgoing,b.inbound)
  assert.deepEqual(c.inbound,c.outgoing)
  assert.notEqual(c.inbound[0],d.inbound[0])
  assert.deepEqual(e.inbound,[c.outgoing[0],d.outgoing[0]])
  assert.ok(!e.inbound.includes(e.outgoing[0]))
  assert.equal(g.col,f.col)
  assert.notEqual(g.outgoing[0],f.inbound[0])
})

test('브랜치, 변경 파일·폴더, 삭제 및 경로 탈출 거부',async t=>{
  const {git,load,add,file}=fixture(t)
  git('switch','-qc','topic')
  git('mv','한 글.txt','nested.txt')
  git('commit','-qm','feat:: 이동')
  git('rm','-q','nested.txt')
  git('commit','-qm','feat:: 제거')
  add('새 파일')
  const opts={filter:'refs/heads/topic',path:'nested.txt'}
  assert.deepEqual((await load(opts)).rows.map(r=>r.title),['feat:: 제거','feat:: 이동'])
  assert.equal((await load({...opts,filter:'refs/heads/main'})).rows.length,0)
  assert.match((await load({path:'../file'})).error,/상대 경로/)
  assert.match((await load({filter:'--all'})).error,/대상/)
  git('switch','-q','main')
  git('switch','-qc','folder')
  mkdirSync(join(dirname(file),'src'))
  git('mv','한 글.txt','src/new.txt')
  git('commit','-qm','feat:: 이름 변경')
  assert.deepEqual((await load({filter:'refs/heads/folder',path:'src'})).rows.map(r=>r.title),['feat:: 이름 변경'])
  assert.equal((await load({filter:'refs/heads/main',path:'한 글.txt'})).rows.length,1)
})

test('추적 대상이 없는 브랜치와 태그, 빈 결과도 JSON 응답을 반환한다',async t=>{
  const {git,load}=fixture(t)
  assert.equal((await load()).tracking,null)
  git('tag','demo')
  assert.equal((await load({filter:'refs/tags/demo'})).tracking,null)
  assert.deepEqual((await load({path:'missing'})).rows,[])
})

test('서로 다른 이름의 추적 브랜치 도달성과 전환, 경로 필터, 분리된 HEAD',async t=>{
  const {git,add,load}=fixture(t)
  const base=git('rev-parse','HEAD')
  git('remote','add','origin','.')
  const track=oid=>git('update-ref','refs/remotes/origin/team',oid)
  track(base)
  git('branch','--set-upstream-to=origin/team','main')
  const flags=async options=>(await load(options)).rows.map(r=>r.sync).sort()
  assert.deepEqual(await flags(),['both'])
  add('로컬')
  assert.deepEqual(await flags(),['both','local'])
  git('switch','-qc','side',base)
  add('원격')
  track('HEAD')
  assert.deepEqual(await flags(),[undefined,undefined,undefined])
  git('switch','-q','main')
  assert.deepEqual(await flags(),['both','local','remote'])
  assert.deepEqual(await flags({filter:'refs/remotes/origin/team',path:'한 글.txt'}),['both','remote'])
  git('switch','--detach','-q',base)
  assert.deepEqual(await flags(),[undefined,undefined,undefined])
  git('switch','-qc','behind',base)
  git('branch','--set-upstream-to=origin/team','behind')
  assert.deepEqual(await flags(),['both','remote',undefined])
})
