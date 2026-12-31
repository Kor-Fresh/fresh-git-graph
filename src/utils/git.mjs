import {t} from './request-locale.mjs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, realpathSync } from 'node:fs'
import { lstat } from 'node:fs/promises'
import { resolve, isAbsolute, dirname, basename } from 'node:path'
import { createHash } from 'node:crypto'

const run = promisify(execFile)
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const lines = s => s.trimEnd().split('\n').filter(Boolean)
export function requireValid(ok, message = t('대상 정보가 올바르지 않습니다. 새로 고침하세요.')) {
  if (!ok) throw Error(message)
}

export async function repository(orca) {
  const ctx = await orca.host.call('workspace.readContext')
  const { workspaces } = await orca.host.call('workspace.list')
  const w = workspaces.find(item => item.id && item.id === ctx?.workspaceId)
  requireValid(w && [null,'local'].includes(w.hostId) && isAbsolute(w.path) && !/^[\\/]{2}/.test(w.path),
    t('활성 로컬 작업공간을 확인할 수 없습니다.'))
  const cwd = realpathSync(w.path)
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))
  Object.assign(env, { GIT_TERMINAL_PROMPT:'0', GIT_EDITOR:'true', GIT_NO_LAZY_FETCH:'1',
    GIT_OPTIONAL_LOCKS:'0' })
  async function git(...args) {
    try {
      const result = await run('git', ['--no-pager','--literal-pathspecs','--no-replace-objects',
        '-c','core.fsmonitor=false','-c','core.quotePath=false','-c','color.ui=false',
        '-c','rebase.autoStash=false','-c','merge.autoStash=false','-c','rebase.updateRefs=false',
        ...args], {cwd, env, windowsHide:true, maxBuffer:4*1024*1024, timeout:30000})
      return result.stdout
    } catch(e) {
      // --no-index의 차이 코드는 1이며 줄바꿈 변환 경고가 함께 출력될 수 있다.
      if(args[0]==='diff' && args[1]==='--no-index' && e.code===1 && e.stdout.startsWith('diff --git '))return e.stdout
      const reason = e.killed ? t('시간 초과') : e.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? t('출력 4 MiB 초과') :
        e.stderr?.replace(/\S+:\/\/\S+/g,t('[주소]')).slice(0,450) || e.code
      throw Error('Git '+args[0]+t(' 실패 · ')+reason)
    }
  }
  const [top,dir] = (await git('rev-parse','--show-toplevel','--absolute-git-dir')).trimEnd().split('\n')
  const root = realpathSync(top)
  requireValid(root === cwd,t('저장소 루트를 작업공간으로 열어 주세요.'))
  const id = digest([w.id,root])
  return {git, root, id, dir, workspaceId:w.id}
}

export async function snapshot({git, id, root, dir}) {
  const [raw, branch, status, trees, url] = await Promise.all([
    git('for-each-ref','--sort=-committerdate','--format=%(refname)%09%(objectname)%09%(*objectname)%09%(upstream:short)%09%(symref)%09%(upstream)','refs/heads','refs/remotes','refs/tags'),
    git('branch','--show-current'),
    git('status','--porcelain=v1','-z','--untracked-files=all','--ignore-submodules=none'),
    git('worktree','list','--porcelain','-z'), git('remote','get-url','origin').catch(()=>'')
  ])
  const refs = lines(raw).flatMap(line => {
    const [key,oid,peeled,upstream,sym,tracking] = line.split('\t')
    const [,kind,...parts] = key.split('/')
    return sym ? [] : [{key,kind,name:parts.join('/'),oid:peeled||oid,upstream:upstream||'',tracking:tracking||''}]
  })
  const current = branch.trimEnd()
  const head = current ? refs.find(r=>r.key==='refs/heads/'+current)?.oid || '' :
    (await git('rev-parse','--verify','HEAD')).trim()
  const op = ['rebase-merge','rebase-apply','CHERRY_PICK_HEAD','REVERT_HEAD','MERGE_HEAD','sequencer','BISECT_START','index.lock']
    .find(file=>existsSync(resolve(dir,file))) || ''
  const entries = status.split('\0').filter(Boolean)
  const changes=[]
  for(let i=0;i<entries.length;i++) {
    const entry=entries[i], [x,y]=entry, path=entry.slice(3)
    if(x==='?') changes.push({kind:'untracked',status:'?',path})
    else if(['DD','AU','UD','UA','DU','AA','UU'].includes(entry.slice(0,2))){
      changes.push({kind:'unstaged',status:'U',path})
    }else{
      for(const [kind,status] of [['staged',x],['unstaged',y]]){
        if(status===' ')continue
        const change={kind,status,path}
        if('RC'.includes(status))change.previousPath=entries[++i]
        changes.push(change)
      }
    }
  }
  const staged=changes.some(c=>c.kind==='staged')
  const work=changes.filter(c=>c.kind!=='staged')
  const unstaged=work.length>0
  // 이미 수정된 파일을 다시 저장하면 status 문자는 그대로다. 대량 변경도 동시 조회 수를 제한한다.
  const stats=[]
  for(let i=0;i<work.length;i+=64){
    stats.push(...await Promise.all(work.slice(i,i+64).map(async ({path})=>{
      const info=await lstat(resolve(root,path)).catch(()=>null)
      return info && [info.mtimeMs,info.ctimeMs,info.size]
    })))
  }
  const index = staged ? await git('diff','--cached','--raw','--no-abbrev','-z','--no-ext-diff') : ''
  const match = url.trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/[\w.-]+?)(?:\.git)?$/i)
  const github = match ? 'https://github.com/'+match[1] : ''
  const graphStamp=digest([id,raw,head,current,trees,url])
  return {id, current, head, refs, github, op, staged, unstaged, dirty:!!status, changes, graphStamp,
    busy:trees.split('\0').filter(x=>x.startsWith('branch ')).map(x=>x.slice(7)),
    stamp:digest([graphStamp,op,status,index,stats])}
}

export async function changeDiff({git,root},s,{path,kind}){
  const change=s.changes.find(c=>c.path===path && c.kind===kind)
  requireValid(change)
  const safe=['--no-ext-diff','--no-textconv']
  if(kind==='untracked'){
    // 중첩 저장소 등 디렉터리는 --no-index로 재귀 조회하지 않는다.
    const file=resolve(root,path)
    const info=await lstat(file)
    requireValid(info.isFile() || info.isSymbolicLink())
    return git('diff','--no-index',...safe,'--','/dev/null','./'+path)
  }
  return git('diff',...safe,...(kind==='staged'?['--cached']:[]),'--',
    ...(change.previousPath?[change.previousPath]:[]),path)
}

// 커밋별 호출 없이 두 팁의 도달 집합을 구한다. 잘린 집합의 부재는 근거로 삼지 않는다.
export async function trackingRows({git},s,filter,rows){
  const selected=s.refs.find(r=>r.key===(filter||'refs/heads/'+s.current))
  const locals=selected?.kind==='remotes'?s.refs.filter(r=>r.tracking===selected.key):[selected]
  const local=locals.find(r=>r?.key==='refs/heads/'+s.current)||(locals.length===1?locals[0]:null)
  if(local?.kind!=='heads')return null
  const remote=s.refs.find(r=>r.kind==='remotes'&&r.key===local.tracking)
  if(!remote)return null
  const list=async oid=>new Set(lines(await git('rev-list','--max-count=60000',oid,'--')))
  const [a,b]=await Promise.all([list(local.oid),list(remote.oid)])
  const diff=a.size===60000||b.size===60000?
    new Set(lines(await git('rev-list','--left-right','--max-count=60000',local.oid+'...'+remote.oid,'--'))):null
  for(const row of rows){
    const l=a.has(row.oid),r=b.has(row.oid)
    if(l&&r)row.sync='both'
    else if((l&&b.size<60000)||diff?.has('<'+row.oid))row.sync='local'
    else if((r&&a.size<60000)||diff?.has('>'+row.oid))row.sync='remote'
  }
  return {local:local.name,remote:remote.name}
}

export async function log({git}, s, filter='', path='') {
  requireValid(!filter || s.refs.some(r=>r.key===filter))
  requireValid(typeof path==='string' && path.length<=1024 && !/[\x00-\x1f\\:]/.test(path) &&
    !path.startsWith('/') && !path.split('/').some(part=>part==='..'||part==='.'),t('저장소 기준 상대 경로를 입력하세요.'))
  if (!s.head && !s.refs.length) return []
  const raw = await git('log','--date-order','-n','400','--no-show-signature',
    '--format=%x00%H%x00%P%x00%aN%x00%at%x00%s%x00',
    ...(path?['--full-history','--diff-merges=first-parent','--no-renames','--name-only']:[]),
    ...(filter ? [filter] : ['--branches','--tags','--remotes',...(s.head?['HEAD']:[])]),'--',...(path?[path]:[]))
  const values = raw.split('\0'), rows = []
  for(let i=1;i+5<values.length;i+=6) {
    const [oid,p,author,time,title,files] = values.slice(i,i+6)
    if(path && !files.trim()) continue
    rows.push({oid, parents:p.split(' ').filter(Boolean), author, time:Number(time), title})
  }
  return rows
}

export async function inspect({git}, s, {oid, mode, file}) {
  requireValid(typeof oid==='string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid))
  const safe = ['--no-ext-diff','--no-textconv']
  if(mode==='patch') {
    requireValid(!(await git('show','-s','--format=%P',oid)).trim().includes(' '),t('병합 커밋은 단일 패치로 내보낼 수 없습니다.'))
    return git('format-patch','-1','--stdout','--binary',...safe,oid,'--')
  }
  if(mode==='tree') return (await git('ls-tree','-r','--name-only','-z',oid)).split('\0').filter(Boolean)
  if(mode==='blob') {
    requireValid(typeof file==='string' && !!file)
    const type = await git('cat-file','-t',oid+':'+file)
    requireValid(type.trim()==='blob')
    const data=await git('cat-file','blob',oid+':'+file)
    return data.includes('\0')?t('바이너리 파일'):data
  }
  requireValid(['commit','compare','work'].includes(mode))
  const args = mode==='commit' ? ['show','--format=','--diff-merges=first-parent',oid] :
    ['diff',oid,...(mode==='compare'?[s.head]:[])]
  return file===undefined
    ? (await git(...args,...safe,'--no-renames','--name-only','-z','--')).split('\0').filter(Boolean)
    : git(...args,...safe,'--no-renames','--',file)
}

async function checkMergePaths(git,head,oid){
  // 공통 조상 이후 추가된 파일과 이름 변경의 도착 경로를 확인한다.
  const added=await git('diff','--no-ext-diff','--no-renames','--diff-filter=A','--name-only','-z',head+'...'+oid,'--')
  if(!added)return
  const insensitive=(await git('config','--type=bool','--default=false','--get','core.ignorecase')).trim()==='true'
  const normalize=path=>insensitive?path.toLowerCase():path
  const files=new Set(),dirs=new Set(),roots=new Set()
  for(const path of added.split('\0').filter(Boolean)){
    roots.add(path.split('/')[0])
    const key=normalize(path)
    files.add(key)
    for(let i=key.indexOf('/');i>=0;i=key.indexOf('/',i+1))dirs.add(key.slice(0,i))
  }
  // 무관한 빌드 폴더는 탐색하지 않고 대상 경로 안에서는 무시된 파일도 보호한다.
  const paths=[...roots].map(path=>(insensitive?':(icase,literal)':':(literal)')+path)
  for(let offset=0;offset<paths.length;offset+=64){
    const others=await git('--no-literal-pathspecs','ls-files','--others','-z','--',...paths.slice(offset,offset+64))
    for(const path of others.split('\0').filter(Boolean)){
      const key=normalize(path.replace(/\/$/,''))
      let conflict=files.has(key)||dirs.has(key)
      for(let i=key.indexOf('/');!conflict&&i>=0;i=key.indexOf('/',i+1))conflict=files.has(key.slice(0,i))
      requireValid(!conflict,t('병합 경로 충돌 · ')+path+t(' · 파일을 다른 위치로 옮기거나 이름을 바꾼 뒤 다시 시도하세요.'))
    }
  }
}

export async function plan({git,root}, s, {action,oid,key,value=''}) {
  const ref = s.refs.find(r=>r.key===key)
  const local = ref?.kind==='heads'
  const name = local ? ref.name : ''
  const current = s.current
  const target = (ref?.name || '')+' '+oid
  const head = current || t('분리된 HEAD')
  if(action==='checks'){
    requireValid(s.github && typeof oid==='string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid),t('GitHub origin이 필요합니다.'))
    return [t('GitHub에 저장소 이름과 커밋 해시를 전송해 PR 및 CI 조회 · ')+s.github+' · '+oid,
      ['api','--hostname','github.com','repos/'+s.github.slice('https://github.com/'.length)+'/commits/'+oid]]
  }
  requireValid(typeof value==='string' && value.length<=160 && !/[\x00-\x1f]/.test(value))
  if(action==='abort') {
    const command = ({'rebase-merge':'rebase','rebase-apply':'rebase',MERGE_HEAD:'merge',
      CHERRY_PICK_HEAD:'cherry-pick',REVERT_HEAD:'revert'})[s.op]
    requireValid(command,t('자동 중단할 수 없는 작업입니다.'))
    return [t('진행 중인 ')+command+t(' 중단 · 충돌 해결 내용이 사라질 수 있습니다'),[command,'--abort']]
  }
  requireValid(!s.op,t('진행 중인 작업 또는 잠금 · ')+s.op)
  if(action==='merge')requireValid(s.changes.every(c=>c.kind==='untracked'),t('추적 중인 파일과 스테이징된 변경을 먼저 정리하세요.'))
  else requireValid(!s.dirty || action==='commit',t('변경 사항을 먼저 정리하세요. 추적하지 않는 파일도 포함됩니다.'))
  if(action==='commit') {
    requireValid(!s.unstaged,t('스테이징하지 않은 변경이 있습니다.'))
    requireValid(s.staged && current && /^feat:: \S/.test(value) && !/\bstart\b/i.test(value),t('스테이징과 feat:: 형식의 메시지가 필요합니다.'))
    return [t('스테이징된 전체 변경 커밋 · ')+value,['commit','-m',value]]
  }
  requireValid(typeof oid==='string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid) && (!key || ref?.oid===oid))
  requireValid((await git('rev-parse','--verify',oid+'^{commit}')).trim()===oid)
  if(local && name!==current && ['switch','delete'].includes(action)) requireValid(!s.busy.includes(key),t('다른 워크트리에서 사용 중입니다.'))
  if(local) requireValid(!name.startsWith('-') && name!=='HEAD' && !/^[a-f0-9]{40,64}$/.test(name))
  if(['branch','tag','worktree'].includes(action)) {
    requireValid(/^[\p{L}\p{N}_][\p{L}\p{N}._/-]{0,99}$/u.test(value) && !/^HEAD$/i.test(value))
    await git('check-ref-format','refs/'+(action==='tag'?'tags':'heads')+'/'+value)
    if(action==='worktree') {
      const path=resolve(dirname(root),basename(root)+'-'+value.replaceAll('/','-'))
      requireValid(!existsSync(path),t('이미 존재하는 경로입니다.'))
      return [t('새 워크트리 ')+path+' · '+value+' ← '+target,['worktree','add','-b',value,path,oid]]
    }
    return [(action==='tag'?t('태그 '):t('브랜치 '))+value+' ← '+target,[action,value,oid]]
  }
  if(action==='switch') {
    requireValid(local && name!==current)
    return [t('체크아웃 → ')+target,['switch','--no-guess','--no-overwrite-ignore',name]]
  }
  if(action==='detach') return [t('분리된 HEAD로 체크아웃 → ')+target,['switch','--no-overwrite-ignore','--detach',oid]]
  requireValid(current && s.head,t('로컬 브랜치를 먼저 체크아웃하세요.'))
  if(action==='merge'){
    const source=local?t('로컬 브랜치'):ref?.kind==='remotes'?t('원격 추적 브랜치'):''
    const summary=(source?source+' · ':'')+target+' → '+head
    if(!(await git('rev-list','-1',oid,'--not',s.head,'--')).trim())return [t('최신 상태')+' · '+summary,null]
    await checkMergePaths(git,s.head,oid)
    return [summary+t(' 병합'),['merge','--no-edit','--no-autostash','--no-overwrite-ignore',oid]]
  }
  if(action==='push'){
    requireValid(s.github,t('GitHub origin이 필요합니다.'))
    const url=s.github+'.git'
    const destination='refs/heads/'+current
    await git('merge-base','--is-ancestor',oid,s.head)
    const urls=await git('remote','get-url','--push','--all','origin')
    requireValid(urls.trim()===url,t('단일 GitHub HTTPS origin 푸시 주소(.git)가 필요합니다.'))
    const mirror=await git('config','--type=bool','--default=false','--get','remote.origin.mirror')
    requireValid(mirror.trim()==='false',t('미러 원격에는 푸시할 수 없습니다.'))
    return [t('외부 전송 · Kor-Fresh로 ')+oid+t('까지 → ')+url+' '+destination+t(' (강제 푸시 안 함)'),
      ['-c','protocol.allow=never','-c','protocol.https.allow=always','-c','http.followRedirects=false',
       '-c','credential.helper=','-c','credential.helper=!gh auth git-credential','-c','http.extraHeader=',
       'push','--no-follow-tags','--recurse-submodules=no','origin',oid+':'+destination]]
  }
  if(action==='pullMerge'||action==='pullRebase'){
    requireValid(s.github && ref?.kind==='remotes' && ref.name.startsWith('origin/'),
      t('GitHub origin의 원격 브랜치를 선택하세요.'))
    const source='refs/heads/'+ref.name.slice(7)
    await git('check-ref-format',source)
    const url=s.github+'.git'
    requireValid((await git('ls-remote','--get-url',url)).trim()===url,t('URL 재작성 설정을 확인하세요.'))
    const rebase=action==='pullRebase'
    return [t('외부 연결 · ')+url+t(' 최신 ')+source+(rebase?t(' 위로 ')+head+t(' 리베이스'):' → '+head+t(' 병합')),
      ['-c','protocol.allow=never','-c','protocol.https.allow=always','-c','http.followRedirects=false',
       'pull',rebase?'--rebase':'--no-rebase','--no-autostash','--no-recurse-submodules','--no-edit',url,source]]
  }
  if(action==='drop'){
    const parents=(await git('show','-s','--format=%P',oid)).trim().split(' ')
    requireValid(parents.length===1 && parents[0] && oid!==s.head,t('루트와 병합 커밋은 제외됩니다. HEAD는 실행 취소를 사용하세요.'))
    await git('merge-base','--is-ancestor',oid,s.head)
    requireValid(!(await git('rev-list','--merges','-1',oid+'..'+s.head)).trim(),t('병합 이력이 포함되어 있습니다.'))
    requireValid(!(await git('branch','-r','--contains',oid)).trim(),t('원격에 포함된 커밋입니다.'))
    return [t('커밋 삭제 · ')+target+t(' 제외 후 후속 이력 재작성'),['rebase','--no-autostash','--empty=stop','--onto',parents[0],oid]]
  }
  if(action==='delete') {
    requireValid(local && current!==name)
    await git('merge-base','--is-ancestor',oid,s.head)
    return [t('병합된 로컬 브랜치 삭제 · ')+target,['branch','-d','--',name]]
  }
  if(action==='undo' || action==='amend') {
    requireValid(oid===s.head,t('현재 최신 커밋만 가능합니다.'))
    if(action==='undo') {
      const parents=(await git('show','-s','--format=%P',oid)).trim().split(' ')
      requireValid(parents.length===1 && parents[0],t('부모가 하나인 커밋만 가능합니다.'))
      return [t('최신 커밋 취소 · 스테이징 유지 → ')+parents[0],['reset','--soft',parents[0]]]
    }
    requireValid(/^feat:: \S/.test(value) && !/\bstart\b/i.test(value),t('feat:: 형식의 메시지가 필요합니다.'))
    return [t('최신 커밋 메시지 변경 · ')+value,['commit','--amend','-m',value]]
  }
  const actions = {
    rebase:[head+' → '+target+t(' 위로 리베이스'),['rebase','--no-autostash',oid]],
    pick:[target+' → '+head+t(' 체리픽'),['cherry-pick',oid]],
    revert:[target+t(' 되돌리기 커밋 생성'),['revert','--no-edit',oid]],
    soft:[head+' → '+target+t(' 재설정 · 스테이징 유지'),['reset','--soft',oid]],
    mixed:[head+' → '+target+t(' 재설정 · 스테이징 해제'),['reset','--mixed',oid]],
    squash:[target+' → '+head+t(' 스쿼시 병합 · 커밋 전 스테이징'),['merge','--squash','--no-overwrite-ignore',oid]]
  }
  requireValid(Object.hasOwn(actions,action))
  return actions[action]
}

export async function githubChecks(args) {
  async function query(endpoint,filter){
    try{
      const {stdout}=await run('gh',[...args.slice(0,-1),args.at(-1)+'/'+endpoint,'--jq',filter],
        {windowsHide:true,timeout:12000,maxBuffer:128*1024,env:{...process.env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'}})
      return stdout.trim()||t('결과 없음')
    }catch{
      throw Error(t('GitHub CLI 조회 실패 · gh 설치, 인증과 읽기 권한을 확인하세요.'))
    }
  }
  const [prs,checks]=await Promise.all([
    query('pulls','.[] | [.number,.state,.title] | @tsv'),
    query('check-runs','.check_runs[] | [.name,(.conclusion // .status)] | @tsv')
  ])
  return 'PR\n'+prs+'\n\nCI\n'+checks
}

export async function verifyAccount() {
  let login
  try {
    const result=await run('gh',['api','--hostname','github.com','user','--jq','.login'],
      {timeout:10000,windowsHide:true,env:{...process.env,GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1'}})
    login=result.stdout.trim()
  } catch {
    throw Error(t('GitHub CLI 인증 상태를 확인할 수 없어 푸시를 중단했습니다.'))
  }
  requireValid(login==='Kor-Fresh',t('Kor-Fresh 계정이 아니므로 푸시를 중단했습니다.'))
}
