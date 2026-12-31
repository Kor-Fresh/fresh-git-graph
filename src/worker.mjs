import {updater} from './utils/update.mjs'
import {t,requestLocale} from './utils/request-locale.mjs'
import { randomUUID } from 'node:crypto'
import {previewProject,applyProject} from './utils/project.mjs'
import { repository, snapshot, log, trackingRows, inspect, changeDiff, plan, requireValid, githubChecks, verifyAccount } from './utils/git.mjs'

export default function activate(orca) {
  let pending, writing=false
  let active=0, updating=false
  const update=updater(orca.storage,()=>{
    if(active||writing||drafts.size||pending?.expires>Date.now())return null
    updating=true
    return ()=>{updating=false}
  })
  const visible = new Map()
  // 입력 초안은 워커 수명 안에서만 유지한다. 저장소 상태가 바뀌면 다시 열지 않는다.
  const drafts=new Map()
  orca.panels.handle('graph', input => requestLocale.run(input.lang,async()=>{
    if(input.type==='updates'&&['info','check','auto','install'].includes(input.mode)){
      const result=await update(input.mode)
      if(input.mode==='auto')console.info('Git Graph auto',result.status||'off')
      return result
    }
    active++
    try {
      if(input.type==='draft'){
        requireValid(!updating)
        const {stamp,draft}=input
        requireValid(typeof stamp==='string'&&/^[a-f0-9]{64}$/.test(stamp))
        if(draft===null)drafts.delete(stamp)
        else{
          const {field,oid,key,value}=draft
          requireValid(['branch','tag','worktree','commit','amend','revision','branches','byBranch','byUser','byPath','byDate'].includes(field)
            &&[oid,key,value].every(v=>typeof v==='string'&&v.length<=4096))
          drafts.set(stamp,{field,oid,key,value})
          if(drafts.size>8)drafts.delete(drafts.keys().next().value)
        }
        return {done:true}
      }
      requireValid(!updating&&!writing,t('다른 작업이 진행 중입니다.'))
      const repo = await repository(orca)
      const {type,stamp,oid} = input
      requireValid(!writing)
      if(input.repoId!==undefined)requireValid(repo.id===input.repoId)
      if(type==='project'){
        requireValid(input.repoId===repo.id)
        writing=true
        try{
          requireValid(stamp===(await snapshot(repo)).stamp)
          pending=null
          const project=await previewProject(repo)
          if(!project.rows.some(row=>!row.reason))return project
          const token=randomUUID()
          pending={token,project,id:repo.id,expires:Date.now()+60000}
          return {...project,token}
        }finally{writing=false}
      }
      if(type==='apply') {
        const ticket = pending
        requireValid(ticket && input.token===ticket.token && ticket.expires>Date.now(),t('확인이 만료되었습니다.'))
        pending = null
        writing = true
        try {
          if(ticket.project){
            requireValid(ticket.id===repo.id)
            return await applyProject(repo,ticket.project)
          }
          if(ticket.input.action==='push'){
            requireValid(ticket.stamp===(await snapshot(repo)).stamp)
            await verifyAccount()
          }
          const s = await snapshot(repo)
          requireValid(ticket.stamp===s.stamp,t('작업공간이나 상태가 변경되었습니다. 다시 확인하세요.'))
          const [,args] = await plan(repo,s,ticket.input)
          requireValid((await repository(orca)).id===repo.id)
          if(ticket.input.action==='checks') return {checks:await githubChecks(args)}
          await repo.git(...args)
          return {done:true}
        } finally { writing=false }
      }
      const s = await snapshot(repo)
      if(type==='poll')return stamp===s.stamp ? {changed:false} : {changed:true,snapshot:s}
      if(type==='load') {
        const rows = await log(repo,s,input.filter,input.path)
        visible.set(s.graphStamp,new Set([...rows,...s.refs].map(r=>r.oid)))
        if(visible.size>8) visible.delete(visible.keys().next().value)
        const tracking=await trackingRows(repo,s,input.filter,rows).catch(()=>null)
        return {...s,rows,tracking,workspaceId:repo.workspaceId,draft:drafts.get(s.stamp)??null}
      }
      requireValid(stamp===s.stamp,t('저장소가 변경되었습니다. 새로 고침하세요.'))
      if(type==='changes')return {diff:await changeDiff(repo,s,input)}
      requireValid(visible.get(s.graphStamp)?.has(oid) || (type==='prepare' && ['commit','abort'].includes(input.action)))
      if(type==='inspect') return {data:await inspect(repo,s,input)}
      requireValid(type==='prepare' && !writing)
      const [summary,args] = await plan(repo,s,input)
      if(!args)return {upToDate:true,summary}
      const token = randomUUID()
      pending = {token,input,stamp,expires:Date.now()+60000}
      return {token,summary,command:input.action==='checks'?'gh api · pulls / check-runs':'git '+args.map(a=>JSON.stringify(a)).join(' '),path:repo.root}
    } catch(error) { return {error:error.message} }
    finally {active--}
  }))
}
