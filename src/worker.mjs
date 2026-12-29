import {updater} from './utils/update.mjs'
import {t,requestLocale} from './utils/request-locale.mjs'
import { randomUUID } from 'node:crypto'
import { repository, snapshot, log, trackingRows, inspect, changeDiff, plan, requireValid, githubChecks, verifyAccount } from './utils/git.mjs'

export default function activate(orca) {
  let pending, writing=false
  let active=0, updating=false
  const update=updater(orca.storage,()=>{
    if(active||writing||pending?.expires>Date.now())return null
    updating=true
    return ()=>{updating=false}
  })
  const visible = new Map()
  orca.panels.handle('graph', input => requestLocale.run(input.lang,async()=>{
    if(input.type==='updates'&&['info','check','auto','install'].includes(input.mode)){
      const result=await update(input.mode)
      if(input.mode==='auto')console.info('Git Graph auto',result.status||'off')
      return result
    }
    active++
    try {
      requireValid(!updating&&!writing,t('다른 작업이 진행 중입니다.'))
      const repo = await repository(orca)
      const {type,stamp,oid} = input
      if(type==='apply') {
        const ticket = pending
        requireValid(ticket && input.token===ticket.token && ticket.expires>Date.now(),t('확인이 만료되었습니다.'))
        pending = null
        writing = true
        try {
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
        return {...s,rows,tracking}
      }
      requireValid(stamp===s.stamp,t('저장소가 변경되었습니다. 새로 고침하세요.'))
      if(type==='changes')return {diff:await changeDiff(repo,s,input)}
      requireValid(visible.get(s.graphStamp)?.has(oid) || (type==='prepare' && ['commit','abort'].includes(input.action)))
      if(type==='inspect') return {data:await inspect(repo,s,input)}
      requireValid(type==='prepare' && !writing)
      const [summary,args] = await plan(repo,s,input)
      const token = randomUUID()
      pending = {token,input,stamp,expires:Date.now()+60000}
      return {token,summary,command:input.action==='checks'?'gh api · pulls / check-runs':'git '+args.map(a=>JSON.stringify(a)).join(' '),path:repo.root}
    } catch(error) { return {error:error.message} }
    finally {active--}
  }))
}
