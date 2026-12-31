import {snapshot} from './git.mjs'
import {t} from './request-locale.mjs'

async function upstreams(git){
  const raw=await git('for-each-ref','--format=%(refname)%09%(upstream:remotename)%09%(upstream:remoteref)%09%(upstream)','refs/heads')
  return new Map(raw.split('\n').filter(Boolean).map(line=>{
    const [key,remote,source,tracking]=line.split('\t')
    return [key,{remote,source,tracking}]
  }))
}

function blocked(s,row){
  if(s.op)return t('Git 작업 진행 중')
  if(s.busy.filter(key=>key===row.key).length>Number(row.current))return t('다른 워크트리에서 사용 중')
  return row.current&&s.dirty?t('미커밋 변경 있음'):''
}

export async function previewProject(repo){
  const {git}=repo
  const failed=[], fetched=new Map()
  const remotes=(await git('remote')).split('\n').filter(Boolean)
  for(const remote of remotes){
    try{
      if(remote.startsWith('-')||remote==='.'||remote.includes(':'))throw Error()
      const prefix='refs/remotes/'+remote+'/'
      await git('check-ref-format',prefix+'branch')
      // 설정된 매핑이나 prune으로 로컬 브랜치와 태그를 건드리지 않는다.
      const raw=await git('-c','protocol.allow=never','-c','protocol.https.allow=always',
        '-c','protocol.ssh.allow=always','-c','protocol.file.allow=always',
        'fetch','--porcelain','--verbose','--no-prune','--no-prune-tags','--no-tags','--no-recurse-submodules',
        '--no-write-fetch-head','--refmap=',remote,'refs/heads/*:'+prefix+'*')
      // 삭제된 원격 브랜치의 오래된 추적 참조는 후보에서 제외한다.
      for(const line of raw.split('\n')){
        // FF의 상태 문자는 공백이므로 상태와 구분자를 먼저 제거한다.
        const [old,oid,key]=line.slice(2).split(' ')
        if(old&&key?.startsWith(prefix))fetched.set(key,{remote,oid})
      }
    }catch{failed.push(remote)}
  }
  const s=await snapshot(repo)
  const links=await upstreams(git)
  const rows=[]
  for(const ref of s.refs.filter(r=>r.kind==='heads')){
    const {remote,source,tracking}=links.get(ref.key)||{}
    const target=fetched.get(tracking)
    const row={name:ref.name,key:ref.key,from:ref.oid,current:s.current===ref.name,
      remote,tracking,to:target?.oid,reason:''}
    rows.push(row)
    if(!remote||remote==='.'||!source?.startsWith('refs/heads/'))row.reason=t('원격 추적 없음')
    else if(failed.includes(remote))row.reason=t('원격 가져오기 실패')
    else if(!target||target.remote!==remote||tracking!=='refs/remotes/'+remote+'/'+source.slice(11))
      row.reason=t('원격 브랜치 확인 불가')
    else if(row.from===row.to)row.reason=t('최신 상태')
    else row.reason=blocked(s,row)
    if(!row.reason){
      try{
        const base=(await git('merge-base',row.from,row.to)).trim()
        if(base!==row.from)row.reason=base===row.to?t('로컬이 앞섬'):t('이력 분기')
      }catch{row.reason=t('FF 확인 실패')}
    }
  }
  return {rows,failed,path:repo.root}
}

export async function applyProject(repo,project){
  const {git}=repo
  let updated=0
  for(const row of project.rows){
    if(row.reason)continue
    try{
      const link=(await upstreams(git)).get(row.key)
      const s=await snapshot(repo)
      const oid=key=>s.refs.find(r=>r.key===key)?.oid
      if(link?.remote!==row.remote||link.tracking!==row.tracking||
        (s.current===row.name)!==row.current||oid(row.key)!==row.from||oid(row.tracking)!==row.to){
        row.reason=t('미리보기 이후 변경됨')
        continue
      }
      row.reason=blocked(s,row)
      if(row.reason)continue
      if(row.current){
        await git('-c','branch.'+row.name+'.mergeOptions=','merge','--ff-only','--no-autostash',
          '--no-overwrite-ignore','--no-edit',row.to)
      }else{
        await git('update-ref','--no-deref','-m','Git Graph FF',row.key,row.to,row.from)
      }
      updated++
    }catch{row.reason=t('경합 또는 FF 실패')}
  }
  return {...project,updated}
}
