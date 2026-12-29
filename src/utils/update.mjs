import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {basename,dirname,join,isAbsolute} from 'node:path'

const key='kor-fresh.fresh-git-graph', repo='Kor-Fresh/fresh-git-graph'
const root=fileURLToPath(new URL('../../',import.meta.url))
const version=JSON.parse(readFileSync(join(root,'orca-plugin.json'))).version
const hash=/^[a-f0-9]{40}$/
const stable=/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/
function compare(a,b){
  const v=b.split('.')
  return a.split('.').map((x,i)=>x-v[i]).find(Boolean)||0
}
let retryAt=0
export async function github(path){
  if(Date.now()<retryAt)throw Error('rate-limit')
  const response=await fetch('https://api.github.com/repos/'+repo+'/'+path,{
    redirect:'error',signal:AbortSignal.timeout(7000),headers:{'User-Agent':'Fresh-Git-Graph'}
  })
  if(response.status===429||(response.status===403&&response.headers.get('x-ratelimit-remaining')==='0')){
    const reset=Number(response.headers.get('x-ratelimit-reset'))*1000
    retryAt=reset>Date.now()?reset:Date.now()+60000
    throw Error('rate-limit')
  }
  if(!response.ok)throw Error()
  return response.json()
}
function release(manifest,sha,tag){
  if(manifest.publisher+'.'+manifest.id!==key||!stable.test(manifest.version)||
    (tag&&tag!=='v'+manifest.version))throw Error()
  return {sha,version:manifest.version,tag:tag||'main'}
}

// 공개 Git 스마트 HTTP의 길이 접두어를 검증하고 완전한 참조 목록만 사용한다.
export async function gitLatest(request=fetch){
  const options=()=>({redirect:'error',signal:AbortSignal.timeout(7000)})
  const response=await request('https://github.com/'+repo+'.git/info/refs?service=git-upload-pack',options())
  if(!response.ok||response.headers.get('content-type')!=='application/x-git-upload-pack-advertisement')throw Error()
  const data=Buffer.from(await response.arrayBuffer())
  const refs=new Map()
  let ended=false
  for(let i=0;i<data.length;){
    const prefix=data.toString('utf8',i,i+4)
    if(!/^[0-9a-f]{4}$/.test(prefix))throw Error()
    const n=parseInt(prefix,16)
    if(!n){i+=4;ended=i===data.length;continue}
    if(n<5||i+n>data.length)throw Error()
    const [oid,ref]=data.toString('utf8',i+4,i+n).split('\0')[0].trimEnd().split(' ')
    if(hash.test(oid)&&ref)refs.set(ref,oid)
    i+=n
  }
  if(!ended)throw Error()
  const tag=[...refs.keys()].filter(k=>k.startsWith('refs/tags/v')&&stable.test(k.slice(11)))
    .sort((a,b)=>compare(b.slice(11),a.slice(11)))[0]
  const sha=tag?(refs.get(tag+'^{}')||refs.get(tag)):refs.get('refs/heads/main')
  if(!hash.test(sha))throw Error()
  const raw=await request('https://raw.githubusercontent.com/'+repo+'/'+sha+'/orca-plugin.json',options())
  if(!raw.ok)throw Error()
  return release(await raw.json(),sha,tag?.slice(10))
}

export async function latest(get=github){
  const tags=await get('tags?per_page=100')
  if(!Array.isArray(tags)||tags.length>=100)throw Error()
  const tag=tags.filter(x=>x.name.startsWith('v')&&stable.test(x.name.slice(1)))
    .sort((a,b)=>compare(b.name.slice(1),a.name.slice(1)))[0]
  const sha=tag?tag.commit.sha:(await get('commits/main')).sha
  if(!hash.test(sha))throw Error()
  const data=await get('contents/orca-plugin.json?ref='+sha)
  const manifest=JSON.parse(Buffer.from(data.content,'base64'))
  return release(manifest,sha,tag?.name)
}

// 설치 경로에서 호스트 프로필을 확인하고 다른 환경으로의 연결을 차단한다.
export async function cli(args,folder=root){
  const owner=dirname(folder), plugins=dirname(owner)
  if(basename(owner)!==key||basename(plugins)!=='plugins')throw Error()
  const exe=[process.env.ORCA_CLI_COMMAND,join(dirname(process.execPath),'resources','bin','orca.exe'),
    process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'Programs','Orca','resources','bin','orca.exe')]
    .find(p=>p&&isAbsolute(p)&&existsSync(p))
  if(!exe)throw Error()
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^ORCA_/i.test(k)))
  env.ORCA_USER_DATA_PATH=dirname(plugins)
  const result=await promisify(execFile)(exe,['plugin',...args,'--json'],{
    env,windowsHide:true,timeout:30000,maxBuffer:4*1024*1024
  }).catch(e=>e)
  const data=JSON.parse(result.stdout)
  if(data.error?.code==='approval_required'||data.error?.code==='approval_stale')return 'approval'
  if(!data.ok)throw Error()
  return data.result
}
export function official(p){
  return p?.pluginKey===key&&!p.isDev&&p.source?.kind==='git'&&
    p.source.url==='https://github.com/'+repo&&hash.test(p.source.resolvedCommit)
}
export function updater(storage,lock,run=cli,get=github){
  let busy=false, cached
  const installed=async()=> (await run(['list'])).plugins.find(p=>p.pluginKey===key)
  return async mode=>{
    const info={version}
    if(busy)return {...info,status:'busy'}
    busy=true
    let unlock
    try{
      const p=await installed().catch(()=>null)
      info.local=!official(p)
      if(!info.local)info.current=p.source.resolvedCommit
      if(mode==='info')return info
      if(mode==='auto'&&await storage.get('autoUpdate')!==true)return info
      // 설정 탭을 다시 열 때만 직전 조회를 재사용한다. 실제 설치 전에는 항상 새로 확인한다.
      const reuse=mode==='check'&&cached?.expires>Date.now()
      const next=info.next=reuse?cached.next:await latest(get).catch(async error=>{
        if(get!==github||error.message!=='rate-limit')throw error
        try{return await gitLatest()}catch{throw error}
      })
      if(reuse)info.cached=true
      if(!reuse)cached={next,expires:Date.now()+300000}
      if(!p)return {...info,status:'failed'}
      if(info.local)return {...info,status:'local'}
      if(next.sha===info.current)return {...info,status:'latest'}
      if(reuse&&cached.aheadOf===info.current)return {...info,status:'available'}
      if(compare(next.version,version)<0||!stable.test(version)||
        (await get('compare/'+info.current+'...'+next.sha)).status!=='ahead')return {...info,status:'blocked'}
      cached.aheadOf=info.current
      if(mode==='check')return {...info,status:'available'}
      if(mode==='auto'&&(await storage.get('autoUpdate')!==true||await storage.get('attempt')===next.sha))
        return {...info,status:'available'}
      unlock=lock()
      if(!unlock)return {...info,status:'busy'}
      const now=await installed()
      if(!official(now)||now.source.resolvedCommit!==info.current||now.source.contentHash!==p.source.contentHash||
        now.version!==version||now.needsReconsent)return {...info,status:'blocked'}
      // 고정된 커밋에는 update가 작동하지 않아 검증한 SHA로만 재설치한다.
      if(mode==='auto'&&await storage.get('autoUpdate')!==true)return {...info,status:'available'}
      await storage.set('attempt',next.sha)
      console.info('Git Graph update',mode,info.current,next.sha)
      const result=await run(['install',repo+'@'+next.sha])
      if(result==='approval')return {...info,status:'approval',command:'orca plugin install '+repo+'@'+next.sha}
      const after=await installed()
      if(!official(after)||after.source.resolvedCommit!==next.sha)throw Error()
      return {...info,status:'done'}
    }catch(error){
      if(!info.next&&cached){info.next=cached.next;info.cached=true}
      if(error.message==='rate-limit')return {...info,status:'limited',retryAt}
      return {...info,status:'failed'}
    }
    finally{unlock?.();busy=false}
  }
}
