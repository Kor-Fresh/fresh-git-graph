import {test} from 'node:test'
import assert from 'node:assert/strict'
import {updater,github,gitLatest} from '../src/utils/update.mjs'
import {readFileSync} from 'node:fs'
const {version}=JSON.parse(readFileSync(new URL('../orca-plugin.json',import.meta.url)))
const a='a'.repeat(40),b='b'.repeat(40)
function fixture(options={}){
  const state={autoUpdate:options.auto}
  const storage={get:k=>state[k],set:(k,v)=>{state[k]=v}}
  const commands=[]
  const source={kind:options.local?'local-path':'git',url:options.url||'https://github.com/Kor-Fresh/fresh-git-graph',resolvedCommit:options.sha||a}
  const run=async args=>{
    if(args[0]==='list')return {plugins:[{pluginKey:'kor-fresh.fresh-git-graph',version,source}]}
    commands.push(args)
    if(options.approval)return 'approval'
    source.resolvedCommit=b
  }
  const get=async path=>{
    if(options.limit)throw Error('rate-limit')
    if(options.offline)throw Error()
    if(path.startsWith('tags'))return options.tags||[]
    if(path==='commits/main')return {sha:b}
    if(path.startsWith('compare/'))return {status:options.history||'ahead'}
    assert.equal(path,'contents/orca-plugin.json?ref='+b)
    return {content:Buffer.from(JSON.stringify({publisher:'kor-fresh',id:'fresh-git-graph',version:options.version||version})).toString('base64')}
  }
  const restart=()=>updater(storage,()=>options.busy?null:()=>{},run,get)
  return {commands,state,update:restart(),restart}
}
test('출처와 버전, 이력, 오프라인, Git 잠금 보호',async()=>{
  for(const [options,status] of [[{local:true},'local'],[{url:'https://example.invalid'},'local'],[{sha:b},'latest'],
    [{offline:true},'failed'],[{version:'0.1.0'},'blocked'],[{history:'diverged'},'blocked'],[{busy:true},'busy']]){
    const f=fixture(options)
    assert.equal((await f.update('install')).status,status)
    assert.equal(f.commands.length,0)
  }
})
test('자동 기본 꺼짐, 재시작 후 중복 방지와 승인 미우회',async()=>{
  const f=fixture({approval:true})
  await f.update('auto')
  assert.equal(f.commands.length,0)
  f.state.autoUpdate=true
  assert.equal((await f.restart()('auto')).status,'approval')
  await f.restart()('auto')
  assert.deepEqual(f.commands,[['install','Kor-Fresh/fresh-git-graph@'+b]])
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
test('안정 태그 우선, 동시 요청 차단 및 같은 버전의 후속 커밋',async()=>{
  const f=fixture({tags:['v0.4.0-rc','v0.1.2','v'+version].map(name=>({name,commit:{sha:b}}))})
  const [ok,busy]=await Promise.all([f.update('install'),f.update('install')])
  assert.equal(ok.status,'done')
  assert.equal(ok.next.tag,'v'+version)
  assert.equal(busy.status,'busy')
  assert.equal((await f.restart()('check')).status,'latest')
})
