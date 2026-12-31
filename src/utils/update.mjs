import {execFile} from 'node:child_process'
import {promisify,isDeepStrictEqual} from 'node:util'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {basename,dirname,join,isAbsolute} from 'node:path'

const key='kor-fresh.fresh-git-graph', repo='Kor-Fresh/fresh-git-graph'
const root=fileURLToPath(new URL('../../',import.meta.url))
const currentManifest=JSON.parse(readFileSync(join(root,'orca-plugin.json')))
const {version}=currentManifest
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
  const published=await get('releases/latest')
  const tag=published.tag_name
  if(published.draft!==false||published.prerelease!==false||typeof tag!=='string'||
    !tag.startsWith('v')||!stable.test(tag.slice(1)))throw Error()
  let {object}=await get('git/ref/tags/'+tag)
  if(object.type==='tag'&&hash.test(object.sha))({object}=await get('git/tags/'+object.sha))
  if(object.type!=='commit'||typeof object.sha!=='string'||!hash.test(object.sha))throw Error()
  if(hash.test(published.target_commitish)&&published.target_commitish!==object.sha)throw Error()
  const data=await get('contents/orca-plugin.json?ref='+object.sha)
  const manifest=JSON.parse(Buffer.from(data.content,'base64'))
  const next=release(manifest,object.sha,tag)
  // 실행 권한과 기여 항목 변경은 사용자가 Orca에서 직접 검토한다.
  next.review=['execution','capabilities','contributes','pluginApi','manifestVersion']
    .some(k=>!isDeepStrictEqual(manifest[k],currentManifest[k]))
  return next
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
function folder(p){
  return p?.pluginKey===key&&!p.isDev&&p.source?.kind==='local-path'&&isAbsolute(p.source.reference)
}
export function updater(storage,lock,run=cli,get=github){
  let busy=false,cached
  const installed=async()=> (await run(['list'])).plugins.find(p=>p.pluginKey===key)
  const enabled=async()=>await storage.get('autoInstallStable')===true
  return async mode=>{
    const info={version}
    if(busy)return {...info,status:'busy'}
    busy=true
    let unlock
    try{
      if(!['auto','check','install','info'].includes(mode))return {...info,status:'blocked'}
      if(mode==='auto'&&!await enabled())return info
      const p=await installed()
      if(!p)throw Error()
      info.local=folder(p)
      if(official(p))info.current=p.source.resolvedCommit
      if(mode==='info')return info
      if(!info.local&&!info.current)return {...info,status:'local'}
      const reuse=mode==='check'&&cached?.expires>Date.now()
      const next=info.next=reuse?cached.next:await latest(get)
      if(reuse)info.cached=true
      else cached={next,expires:Date.now()+300000}
      if(p.version!==version||!stable.test(version)||p.needsReconsent||
        !/^[a-f0-9]{64}$/.test(p.source.contentHash)||compare(next.version,version)<0)return {...info,status:'blocked'}
      if(next.version===version)return {...info,status:'latest'}
      if(info.current&&!(reuse&&cached.aheadOf===info.current)&&(next.sha===info.current||
        (await get('compare/'+info.current+'...'+next.sha)).status!=='ahead'))return {...info,status:'blocked'}
      cached.aheadOf=info.current
      const approval={...info,status:'approval',command:'orca plugin install '+repo+'@'+next.sha}
      if(next.review)return approval
      if(mode!=='install'&&await storage.get('attempt')===next.sha)
        return await storage.get('approvalPending')===next.sha?approval:{...info,status:'retry'}
      if(mode==='check'||(info.local&&!await enabled()))return {...info,status:'available'}
      unlock=lock()
      if(!unlock)return {...info,status:'busy'}
      // 로컬 원본 폴더 대신 실제 실행 중인 설치 패키지의 해시를 확인한다.
      const inspected=await run(['inspect',root])
      const now=await installed()
      if(!inspected.valid||inspected.contentHash!==p.source.contentHash||!now||now.isDev||
        !isDeepStrictEqual(now.source,p.source)||now.version!==version||now.needsReconsent)return {...info,status:'blocked'}
      if((mode==='auto'||info.local)&&!await enabled())return {...info,status:'available'}
      await storage.set('attempt',next.sha)
      const result=await run(['install',repo+'@'+next.sha])
      if(result==='approval'){
        await storage.set('approvalPending',next.sha)
        return approval
      }
      const after=await installed()
      if(!official(after)||after.source.resolvedCommit!==next.sha||after.version!==next.version||after.needsReconsent)throw Error()
      return {...info,status:'done'}
    }catch(error){
      if(!info.next&&cached){info.next=cached.next;info.cached=true}
      if(error.message==='rate-limit'){
        // Git 참조만으로는 공개 릴리스 여부를 증명할 수 없으므로 설치하지 않는다.
        if(mode==='check'&&get===github&&!info.next)info.next=await gitLatest().catch(()=>null)
        return {...info,status:'limited',retryAt}
      }
      return {...info,status:'failed'}
    }
    finally{unlock?.();busy=false}
  }
}
