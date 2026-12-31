import {test} from 'node:test'
import assert from 'node:assert/strict'
import {updater,github,gitLatest} from '../src/utils/update.mjs'
import {readFileSync} from 'node:fs'
const manifest=JSON.parse(readFileSync(new URL('../orca-plugin.json',import.meta.url)))
const {version}=manifest
const a='a'.repeat(40),b='b'.repeat(40),newer=(Number(version.split('.')[0])+1)+'.0.0'
function fixture(options={}){
  const state={autoUpdate:options.legacy,autoInstallStable:options.auto}
  const storage={get:k=>state[k],set:(k,v)=>{state[k]=v}}
  const commands=[],queries=[]
  const url='https://github.com/Kor-Fresh/fresh-git-graph'
  const contentHash='d'.repeat(64)
  let installed={pluginKey:'kor-fresh.fresh-git-graph',version,isDev:options.dev,needsReconsent:options.reconsent,
    source:options.local?{kind:'local-path',reference:process.cwd(),contentHash}:
      {kind:'git',url:options.url||url,resolvedCommit:options.sha||a,contentHash}}
  const run=async args=>{
    if(args[0]==='list')return {plugins:[structuredClone(installed)]}
    if(args[0]==='inspect'&&options.cancel)state.autoInstallStable=false
    if(args[0]==='inspect'&&options.switchSource)installed.source.reference='other'
    if(args[0]==='inspect')return {valid:true,contentHash:options.changed?'e'.repeat(64):contentHash}
    commands.push(args)
    if(options.approval)return 'approval'
    if(options.failure)throw Error()
    installed={...installed,version:newer,source:{kind:'git',url,resolvedCommit:options.after||b,contentHash}}
  }
  const get=async path=>{
    queries.push(path)
    if(options.limit)throw Error('rate-limit')
    if(options.offline)throw Error()
    const next=options.version||newer
    if(path==='releases/latest')return {draft:false,prerelease:false,tag_name:'v'+next,...options.release}
    if(path==='git/ref/tags/v'+next)return {object:{type:'commit',sha:options.badSha||b}}
    if(path.startsWith('compare/'))return {status:options.history||'ahead'}
    assert.equal(path,'contents/orca-plugin.json?ref='+b)
    return {content:Buffer.from(JSON.stringify({...manifest,version:next,...options.manifest})).toString('base64')}
  }
  const restart=()=>updater(storage,()=>options.busy?null:()=>{},run,get)
  return {commands,state,queries,update:restart(),restart}
}
test('폴더 설치도 새 동의를 받아야 검증된 정식판 SHA로 자동 설치한다',async()=>{
  const f=fixture({local:true,legacy:true})
  await f.update('auto')
  assert.deepEqual(f.queries,[])
  assert.deepEqual(f.commands,[])
  assert.equal((await f.update('install')).status,'available')
  assert.deepEqual(f.commands,[])
  f.state.autoInstallStable=true
  assert.equal((await f.update('auto')).status,'done')
  assert.deepEqual(f.commands,[['install','Kor-Fresh/fresh-git-graph@'+b]])
})
test('확인 중 동의를 철회하거나 출처가 바뀌면 중지하고 보류는 다음 확인 때 재시도한다',async()=>{
  for(const option of ['cancel','switchSource']){
    const f=fixture({auto:true,local:true,[option]:true})
    await f.update('auto')
    assert.equal(f.commands.length,0)
  }
  const options={auto:true,local:true,busy:true}
  const f=fixture(options)
  assert.equal((await f.update('auto')).status,'busy')
  options.busy=false
  assert.equal((await f.update('auto')).status,'done')
  assert.equal(f.commands.length,1)
})
test('동일·하위 버전과 사전 출시, 출처, 해시, 권한, 잠금 및 이력 보호',async()=>{
  for(const [options,status] of [[{version},'latest'],[{version:'0.1.0'},'blocked'],
    [{release:{target_commitish:a}},'failed'],[{release:{draft:true}},'failed'],[{release:{prerelease:true}},'failed'],[{version:'1.0.0-rc'},'failed'],
    [{url:'https://example.invalid'},'local'],[{local:true,dev:true},'local'],[{badSha:'bad'},'failed'],
    [{manifest:{publisher:'other'}},'failed'],[{manifest:{version:'1.1.0'}},'failed'],
    [{changed:true,local:true},'blocked'],[{reconsent:true},'blocked'],[{manifest:{capabilities:[]}},'approval'],
    [{offline:true},'failed'],[{history:'diverged'},'blocked'],[{busy:true},'busy']]){
    const f=fixture({...options,auto:true})
    assert.equal((await f.update('auto')).status,status,JSON.stringify(options))
    assert.equal(f.commands.length,0)
  }
})
test('자동 설치 실패·승인 대기·잘못된 결과는 재시작해도 중복 설치하지 않는다',async()=>{
  for(const options of [{approval:true},{failure:true},{after:a}]){
    const f=fixture({local:true,auto:true,...options})
    assert.equal((await f.update('auto')).status,options.approval?'approval':'failed')
    await f.restart()('auto')
    assert.equal(f.commands.length,1)
    assert.equal(f.commands[0].length,2)
  }
})
test('설정 재조회는 캐시를 사용하고 설치 시 한도 초과는 별도로 알린다',async()=>{
  const options={}
  const f=fixture(options)
  assert.equal((await f.update('check')).status,'available')
  options.limit=true
  assert.equal((await f.update('check')).status,'available')
  assert.equal((await f.update('install')).status,'limited')
  assert.equal(f.commands.length,0)
})
test('GitHub 제한 해제 전에는 반복 요청하지 않는다',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:403,headers:{'x-ratelimit-remaining':'0'}}))
  await assert.rejects(github('tags'),/rate-limit/)
  await assert.rejects(github('tags'),/rate-limit/)
  assert.equal(fetch.mock.callCount(),1)
})
test('공식 Git 참조에서 main 또는 가장 높은 안정 태그의 실제 커밋만 조회한다',async()=>{
  const packet=s=>(s.length+4).toString(16).padStart(4,'0')+s
  const main=packet(a+' refs/heads/main\n')
  const tags=packet(a+' refs/tags/v0.2.0\n')+packet(b+' refs/tags/v0.2.0^{}\n')+packet(a+' refs/tags/v1.0.0-rc\n')
  const request=(body,sha,id='fresh-git-graph')=>async(url,options)=>{
    assert.equal(options.redirect,'error')
    if(url.includes('info/refs'))return new Response(body,{headers:{'content-type':'application/x-git-upload-pack-advertisement'}})
    assert.equal(url,'https://raw.githubusercontent.com/Kor-Fresh/fresh-git-graph/'+sha+'/orca-plugin.json')
    return Response.json({publisher:'kor-fresh',id,version:'0.2.0'})
  }
  assert.equal((await gitLatest(request(main+'0000',a))).tag,'main')
  assert.equal((await gitLatest(request(main+tags+'0000',b))).sha,b)
  await assert.rejects(gitLatest(request(main,a)))
  await assert.rejects(gitLatest(request(main+'0000',a,'wrong')))
})
test('동시 요청은 하나만 설치한다',async()=>{
  const f=fixture({auto:true})
  const [ok,busy]=await Promise.all([f.update('auto'),f.update('auto')])
  assert.equal(ok.status,'done')
  assert.equal(ok.next.tag,'v'+newer)
  assert.equal(busy.status,'busy')
  assert.equal(f.commands.length,1)
})
