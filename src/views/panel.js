import {parseDiff,pairDiff} from '../components/diff.js'
import {language,translate} from '../utils/locale.mjs'
import {draw,fitLanes} from '../components/lanes.js'
import {decorate,icon} from '../components/icons.js'
let preference='auto'
const systemLanguage=()=>language('auto',orca.locale||navigator.language)
const t=key=>translate(key,language(preference,orca.locale||navigator.language))
const $=s=>document.querySelector(s)
const popup=$('#popup'), dialog=$('dialog'), graph=$('#graph')
let state, selected, scope='', generation=0, requestNo=0, patchNo=0
let syncing=false,acting=false,localFile,detailMode
const changesButton=$('#changes')
let user='',fromDate='',toDate='',filePath=''
const el=(tag,label,cls='')=>{
  const node=document.createElement(tag)
  if(label!==undefined) node.textContent=label
  node.className=cls
  return node
}
function notice(text,error=false){
  if(text.includes('not a git repository'))text=t('Git 저장소가 있는 작업공간을 선택하세요.')
  $('#notice').replaceChildren(icon(error?'warning':text.endsWith('…')?'refresh':'info'),el('span',text))
  $('#notice').className=error?'error':''
}
function labelIcon(node,type,text){
  node.replaceChildren(icon(type),el('span',text))
}
function localize(){
  document.documentElement.lang=language(preference,orca.locale||navigator.language)
  for(const [id,glyph,key] of [
    ['byBranch','branch','브랜치'],['byUser','user','사용자'],['byDate','date','날짜'],['byPath','tree','경로'],
    ['all','reset','초기화'],['abort','cancel','중단'],['cancel','cancel','취소']]){
    labelIcon($('#'+id),glyph,t(key)+(id.startsWith('by')?' ▾':''))
  }
  for(const [id,key] of [['refresh','새로 고침'],['settings','설정'],['all','필터 모두 초기화']]){
    const node=$('#'+id)
    if(id!=='all')node.replaceChildren(icon(id))
    node.title=t(key)
    node.setAttribute('aria-label',t(key))
  }
  for(const [selector,key] of [['#query','텍스트 또는 해시'],['#filter','브랜치 또는 태그']]){
    $(selector).placeholder=t(key)
    $(selector).setAttribute('aria-label',t(key))
  }
  for(const [selector,key] of [['nav','변경 파일'],['#graph','커밋 그래프'],['#tree','브랜치 목록'],['footer pre','파일 차이']]){
    $(selector).setAttribute('aria-label',t(key))
  }
}
let menuTimer,menuOrigin,draftPopup=false
const menus=[popup]
function collapse(level=0){
  clearTimeout(menuTimer)
  for(const child of menus.splice(level+1)){popupObserver.unobserve(child);child.remove()}
  menus[level]?.querySelectorAll('.open').forEach(item=>item.classList.remove('open'))
}
function close(){
  if(draftPopup){editDraft();draftPopup=false}
  hideRefs()
  collapse()
  popup.hidden=true
  menuOrigin?.classList.remove('git-context-target')
  menuOrigin?.focus({preventScroll:true})
  menuOrigin=null
}
function sub(label,children){return [label,undefined,undefined,children]}
// 모든 메뉴를 문서 바로 아래에 두고 실측값으로 가시 영역 안에 맞춘다.
function placeMenus(){
  if(popup.hidden)return
  const w=Math.min(innerWidth,window.visualViewport?.width||innerWidth)
  const h=Math.min(innerHeight,window.visualViewport?.height||innerHeight)
  const margin=10, bottom=h>600?40:margin
  for(const [i,menu] of menus.entries()){
    menu.style.maxHeight=Math.max(40,h-margin-bottom)+'px'
    menu.style.maxWidth=Math.max(40,w-2*margin)+'px'
    const size=menu.getBoundingClientRect()
    let {x,y}=popup.anchor
    if(i){
      const parent=menus[i-1],box=menu.anchor.getBoundingClientRect()
      const right=box.right+4,left=box.left-size.width-4
      const preferLeft=parent.dataset.direction==='left'||right+size.width>w-margin
      x=preferLeft&&left>=margin?left:right
      y=box.top-5
      menu.dataset.direction=x<box.left?'left':'right'
    }
    menu.style.left=Math.max(margin,Math.min(x,w-size.width-margin))+'px'
    menu.style.top=Math.max(margin,Math.min(y,h-size.height-bottom))+'px'
  }
}
const popupObserver=new ResizeObserver(placeMenus)
popupObserver.observe(popup)
function attachMenu(parent,b,children,glyph){
  decorate(b,children,glyph)
  if(b.disabled){b.tabIndex=-1;return}
  const open=()=>{
    clearTimeout(menuTimer)
    const depth=menus.indexOf(parent)
    if(depth<0||!b.isConnected||popup.hidden)return
    if(b.classList.contains('open'))return
    collapse(depth)
    if(!children)return
    const child=el('div',undefined,'submenu')
    menus.push(child)
    document.body.append(child)
    b.classList.add('open')
    fillMenu(child,children())
    child.anchor=b
    placeMenus()
    popupObserver.observe(child)
  }
  if(children){
    b.setAttribute('aria-haspopup','menu')
    b.onclick=open
  }
  b.onpointerenter=()=>{
    clearTimeout(menuTimer)
    menuTimer=setTimeout(open,parent.querySelector('.open')?320:130)
  }
  b.onpointerleave=()=>clearTimeout(menuTimer)
}
// 짝수 위치는 고정 문구, 홀수 위치는 폭에 맞춰 줄일 참조 이름이다.
function refLabel(glyph,...parts){return {glyph,parts}}
function fillMenu(parent,items){
  parent.onpointerenter=()=>clearTimeout(menuTimer)
  parent.onscroll=()=>collapse(menus.indexOf(parent))
  parent.replaceChildren(...items.map(item=>{
    if(!item)return el('hr')
    const [label,action,reason,children]=item
    const text=label.parts?label.parts.join(''):label
    const b=button(text,action&&(()=>{close();return action()}),reason)
    b.title=reason?text+'\n'+reason:text
    b.setAttribute('aria-label',text)
    attachMenu(parent,b,children,label.glyph)
    if(label.parts){
      const span=b.querySelector('span')
      span.className='ref-label'
      span.replaceChildren(...label.parts.map((part,i)=>el(i%2?'bdi':'span',part)))
    }
    return b
  }))
}
window.addEventListener('resize',placeMenus)
window.visualViewport?.addEventListener('resize',placeMenus)
function safe(fn){
  return async e=>{
    try{await fn(e)}catch(error){notice(error.message,true)}
  }
}
function button(label,fn,reason){
  const b=el('button',label)
  b.disabled=!!reason
  if(reason)b.setAttribute("aria-description",reason)
  b.title=reason||label
  if(!reason)b.onclick=safe(fn)
  return b
}
async function call(type,data={}){
  const result=await orca.plugin.request('graph',{type,lang:document.documentElement.lang,stamp:state?.stamp||'',...data},{timeoutMs:type==='project'||data.project?300000:45000})
  if(result.error) throw Error(result.error)
  return result
}
let loading=false
async function load(filter='',path=filePath,resume=false){
  const id=++generation
  close()
  dialog.close()
  loading=true
  notice(t('저장소 확인 중…'))
  try{
    let data=await call('load',{filter,path})
    if(id!==generation)return
    let view
    if(resume){
      view=await readView(data.id)
      if(id!==generation)return
      if(view){
        filter=data.refs.some(r=>r.key===view.scope)?view.scope:''
        path=view.path
        if(filter||path){
          try{
            const filtered=await call('load',{filter,path,repoId:data.id})
            if(id!==generation)return
            if(filtered.id!==data.id)return resetWorkspace()
            data=filtered
          }catch{filter=path='';view=null}
        }
      }
    }
    if(id!==generation)return
    const same=!!state&&state.id===data.id
    if(!same)clearDetail()
    close()
    state=data
    scope=filter
    filePath=path
    const draft=data.draft
    delete data.draft
    if(view)applyFilters(view)
    present(same)
    if(view)await restoreView(view,id)
    else if(!footer.hidden){
      if(localFile)await showChanges()
      else if(selected)await detail(selected,detailMode,$('.row.selected'),true)
    }
    if(resume&&draft&&id===generation)resumeDraft(draft)
  }finally{
    if(id===generation){
      loading=false
      if(state&&!resume)saveView()
    }
  }
}
function clearDetail(){
  ++requestNo
  footer.hidden=true
  selected=localFile=null
  changesButton.setAttribute('aria-pressed','false')
}
function present(keep=true){
  const aside=$('aside')
  const top=keep?aside.scrollTop:0
  labelIcon($('#branches'),'branch',(state.current||'HEAD')+' ▾')
  tree($('#tree'),$('#filter').value)
  aside.scrollTop=top
  render(keep)
}
async function syncRepository(){
  const before=state
  const blocked=()=>document.hidden||dialog.open||!popup.hidden||acting||loading||before!==state
  if(syncing||!before||blocked())return
  syncing=true
  try{
    const {changed,snapshot}=await call('poll')
    if(!changed||blocked())return
    if(snapshot.id!==before.id)return await resetWorkspace()
    if(snapshot.graphStamp===before.graphStamp){
      state={...before,...snapshot}
      renderStatus()
    }else{
      let filter=scope
      if(filter&&filter==='refs/heads/'+before.current&&before.current!==snapshot.current)
        filter='refs/heads/'+snapshot.current
      if(!snapshot.refs.some(r=>r.key===filter))filter=''
      const data=await call('load',{filter,path:filePath})
      if(blocked())return
      if(data.id!==before.id)return await resetWorkspace()
      state=data
      scope=filter
      present()
    }
    saveView()
    if(footer.hidden)return
    if(localFile){
      if(localFile.path&&JSON.stringify(before.changes)===JSON.stringify(state.changes))
        $('nav .active').click()
      else showChanges()
    }
    else if(selected&&(detailMode==='work'||(detailMode==='compare'&&before.head!==state.head))){
      await detail(selected,detailMode,$('.row.selected'),true)
    }
  }catch(error){
    if(!blocked())notice(error.message,true)
  }finally{syncing=false}
}
let refPopup,refAnchor
function hideRefs(){
  refPopup?.remove()
  refPopup=refAnchor=null
}
function refIcon(kind){
  const glyph=icon('tag')
  glyph.dataset.kind=kind
  return glyph
}
function showRefs(cell,items){
  if(!popup.hidden||menuOrigin||!cell.isConnected||refAnchor===cell)return
  hideRefs()
  refAnchor=cell
  const box=refPopup=el('div',undefined,'ref-popup')
  box.setAttribute('role','tooltip')
  for(const {kind,name} of items){
    const line=el('div',undefined,'ref-item')
    line.dataset.kind=kind
    line.append(refIcon(kind),el('bdi',name))
    box.append(line)
  }
  box.onmouseleave=e=>{if(!cell.contains(e.relatedTarget))hideRefs()}
  document.body.append(box)
  const rect=cell.getBoundingClientRect()
  const above=rect.top-6,below=innerHeight-rect.bottom-6
  box.style.maxHeight=Math.max(0,above,below)+'px'
  const {width,height}=box.getBoundingClientRect()
  box.style.left=Math.max(6,Math.min(rect.left+(rect.width-width)/2,innerWidth-width-6))+'px'
  box.style.top=(height>below&&above>below?rect.top-height:rect.bottom)+'px'
}
function refCell(row,oid,names){
  const cell=el('span',undefined,'refs')
  const head=oid===state.head
  if(!head&&!names.length)return cell
  const branch=head&&names.find(r=>r.key==='refs/heads/'+state.current)
  const items=head?[{kind:'head',name:'HEAD'}]:[]
  const stack=el('span',undefined,'ref-stack')
  // 같은 종류가 많아도 다른 종류의 윤곽과 대표 이름을 남긴다.
  for(const kind of ['heads','remotes','tags']){
    const group=names.filter(r=>r.kind===kind&&r!==branch)
    if(kind==='heads'&&branch)group.unshift(branch)
    for(let i=0;i<Math.min(3,group.length);i++)stack.prepend(refIcon(kind))
    for(const ref of group)items.push(ref)
  }
  if(head)stack.append(refIcon('head'))
  const label=head?branch?.name||t('분리된 HEAD'):items[0].name
  const name=el(branch?'strong':'bdi',label,'ref-name')
  if(head)cell.classList.add('head-badge')
  if(head&&!branch)cell.classList.add('detached')
  cell.title=head&&!branch?label:''
  stack.title=name.title=''
  cell.append(stack,name)
  const types={head:'',heads:t('로컬'),remotes:t('원격'),tags:t('태그')}
  row.setAttribute('aria-description',items.map(r=>(types[r.kind]+' '+r.name).trim()).join(', '))
  cell.onmouseenter=()=>showRefs(cell,items)
  cell.onmouseleave=e=>{if(refAnchor===cell&&!refPopup.contains(e.relatedTarget))hideRefs()}
  // 행 버튼 하나만 탭 순서에 두고 키보드로 긴 목록을 읽을 수 있게 한다.
  row.onfocus=()=>{if(row.matches(':focus-visible'))showRefs(cell,items)}
  row.onblur=()=>{if(refAnchor===cell)hideRefs()}
  row.onkeydown=e=>{
    if(refAnchor===cell&&['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key)){
      e.preventDefault()
      refPopup.scrollTop+=(e.key.endsWith('Down')?1:-1)*(e.key.startsWith('Page')?refPopup.clientHeight:22)
    }
  }
  return cell
}
function render(keep=true){
  if(!state) return
  close()
  const top=keep?graph.scrollTop:0,left=keep?graph.scrollLeft:0
  const focused=keep&&graph.contains(document.activeElement)&&document.activeElement.dataset.oid
  const q=$('#query').value.toLowerCase()
  const refs=new Map()
  for(const r of state.refs){
    if(!refs.has(r.oid))refs.set(r.oid,[])
    refs.get(r.oid).push(r)
  }
  graph.replaceChildren()
  const matches=filterRows(state.rows,q,user,fromDate,toDate)
  if(selected&&!matches.some(row=>row.oid===selected.oid))clearDetail()
  const images=draw(matches)
  let count=0
  matches.forEach((row,i)=>{
    const {oid,title,author,time}=row
    const date=new Date(time*1000)
    const stamp=date.toLocaleString('sv-SE').slice(0,16)
    count++
    const b=button('',()=>detail(row,'commit',b))
    const refsCell=refCell(b,oid,refs.get(oid)||[])
    b.className='row'+(refsCell.childElementCount?' tip':'')
    b.dataset.oid=oid
    if(oid===selected?.oid)b.classList.add('selected')
    b.title=oid+' · '+title+' · '+author+' · '+stamp
    b.append(images[i],el('span',title,'title'),refsCell,
      el('span',author,'author'),el('time',stamp),el('small',oid.slice(0,8)))
    if(row.sync&&state.tracking){
      const label={local:t('로컬에만 있음'),remote:t('원격에만 있음'),both:t('양쪽 공통')}[row.sync]
      const marker=el('span',{local:'↑',remote:'↓',both:'='}[row.sync],'sync '+row.sync)
      marker.title=label+' · '+state.tracking.local+' ↔ '+state.tracking.remote+' · '+t('마지막으로 가져온 원격 추적 정보 기준')
      marker.setAttribute('aria-label',marker.title)
      b.insertBefore(marker,refsCell)
    }
    b.oncontextmenu=e=>{e.preventDefault();commitMenu(e,row)}
    graph.append(b)
    if(oid===focused)b.focus({preventScroll:true})
  })
  if(!count)graph.append(el('p',state.rows.length?t('조건에 맞는 커밋이 없습니다. 필터를 변경하세요.'):t('표시할 커밋이 없습니다.'),'empty'))
  graph.scrollTop=top
  graph.scrollLeft=left
  fitLanes(graph)
  for(const [id,value] of [['byBranch',scope],['byUser',user],['byDate',[fromDate,toDate].filter(Boolean).join(' ~ ')],['byPath',filePath]]){
    $('#'+id).classList.toggle('active',!!value)
    $('#'+id).title=value
  }
  renderStatus()
}
function renderStatus(){
  const count=graph.querySelectorAll('.row').length
  $('#abort').hidden=!state.op
  changesButton.hidden=false
  changesButton.textContent=t('변경')+' '+new Set(state.changes.map(c=>c.path)).size
  changesButton.setAttribute('aria-pressed',String(!!localFile))
  $('#notice').title=state.tracking?t('마지막으로 가져온 원격 추적 정보 기준'):''
  notice([scope||t('전체'),state.tracking&&state.tracking.local+' ↔ '+state.tracking.remote,user,fromDate&&t('시작 ')+fromDate,toDate&&t('종료 ')+toDate,filePath,count+' / '+state.rows.length+t(' 커밋'),state.rows.length===400?t('최근 400개'):'',
    state.op|| (state.dirty?t('변경 있음'):t('작업 트리 깨끗함')),count!==state.rows.length?t('필터 결과'):''].filter(Boolean).join('  ·  '))
}
graph.addEventListener('scroll',()=>{
  hideRefs()
  graph.querySelectorAll('.lit').forEach(piece=>piece.classList.remove('lit'))
  fitLanes(graph)
},{passive:true})
new ResizeObserver(()=>{hideRefs();fitLanes(graph)}).observe(graph)
window.addEventListener('resize',hideRefs)
function tree(root,q,menu=false){
  root.replaceChildren()
  const matches=state.refs.filter(r=>r.name.toLowerCase().includes(q.toLowerCase()))
  const headButton=button(t('HEAD (현재 브랜치)'),()=>load(state.refs.find(r=>r.key==='refs/heads/'+state.current)?.key))
  decorate(headButton,false,'commit')
  if(!menu||headButton.textContent.toLowerCase().includes(q.toLowerCase()))root.append(headButton)
  function folder(parent,label,open){
    const d=el('details')
    d.append(el('summary',label))
    d.open=open
    parent.append(d)
    return d
  }
  for(const [kind,title] of [['recent',t('최근')],['heads',t('로컬')],['remotes',t('원격')],['tags',t('태그')]]){
    const items=kind==='recent'?matches.filter(r=>r.kind==='heads').slice(0,5):matches.filter(r=>r.kind===kind)
    if(!items.length) continue
    const top=folder(root,title,true), dirs=new Map()
    for(const r of items){
      let parent=top, path=''
      const parts=r.name.split('/'), leaf=parts.pop()
      for(const part of parts){
        path+='/'+part
        if(!dirs.has(path)) dirs.set(path,folder(parent,'▱ '+part,!!q||kind==='recent'||parent===top&&kind==='remotes'))
        parent=dirs.get(path)
      }
      const b=button(leaf+(r.upstream?'   '+r.upstream:''),
        e=>menu?branchMenu(e,r):load(r.key))
      if(menu)attachMenu(popup,b,()=>branchItems(r))
      else decorate(b,false,r.kind==='tags'?'tag':r.kind==='heads'&&state.current===r.name?'checks':'branch')
      b.title=r.name+' · '+r.oid
      if(scope===r.key)b.classList.add('active')
      b.oncontextmenu=e=>{e.preventDefault();branchMenu(e,r)}
      parent.append(b)
    }
  }
}
function show(e,items){
  const origin=popup.contains(e.currentTarget)?menuOrigin:e.currentTarget
  close()
  menuOrigin=origin
  if(e.type==='contextmenu')menuOrigin?.classList.add('git-context-target')
  fillMenu(popup,items)
  popup.hidden=false
  popup.scrollTop=0
  popup.anchor={x:e.clientX,y:e.clientY}
  placeMenus()
}
const operations=()=>({
  project:[t('FF 적용'),'pull'],
  switch:[t('체크아웃'),'switch'],detach:[t('리비전 체크아웃'),'switch'],branch:[t('브랜치 만들기'),'add'],
  tag:[t('태그 만들기'),'tag'],worktree:[t('워크트리 만들기'),'worktree'],commit:[t('커밋'),'commit'],
  pick:[t('Cherry-Pick'),'pick'],merge:[t('병합'),'merge'],squash:[t('스쿼시 병합'),'squash'],revert:[t('되돌리기'),'revert'],
  checks:[t('PR · CI 조회'),'checks',t('GitHub에 저장소와 커밋 정보를 전송합니다.')],
  rebase:[t('리베이스'),'rebase',t('현재 브랜치의 커밋 이력을 다시 작성합니다.')],
  pullMerge:[t('풀 후 병합'),'pull'],pullRebase:[t('풀 후 리베이스'),'pull',t('원격 변경을 받으면 로컬 이력이 바뀔 수 있습니다.')],
  push:[t('푸시'),'push',t('선택한 커밋과 이전 이력을 원격 저장소에 전송합니다.')],
  delete:[t('브랜치 삭제'),'delete',t('브랜치 이름과 해당 참조를 삭제합니다.')],
  drop:[t('커밋 삭제'),'delete',t('이 커밋을 제외하고 이후 이력을 다시 작성합니다.')],
  soft:[t('Soft 재설정'),'reset',t('현재 브랜치 위치를 바꾸고 스테이징은 유지합니다.')],
  mixed:[t('Mixed 재설정'),'reset',t('현재 브랜치 위치를 바꾸고 스테이징을 해제합니다.')],
  undo:[t('커밋 취소'),'undo',t('마지막 커밋을 이력에서 제거하고 변경을 스테이징합니다.')],
  amend:[t('메시지 수정'),'edit',t('최신 커밋의 해시가 변경됩니다.')],
  abort:[t('작업 중단'),'cancel',t('충돌 해결 중 편집한 내용이 사라질 수 있습니다.')]
})
function ask(title,text,label,initial='',action='',details=''){
  const previous=menuOrigin||document.activeElement
  const [verb,glyph,warning]=operations()[action]||[label?t('다음'):t('확인'),label?'edit':'check']

  close()
  labelIcon($('#heading'),warning?'warning':glyph,title)
  $('#message').textContent=text
  dialog.querySelector('pre').textContent=details
  dialog.querySelector('pre').hidden=!details
  $('#warning').textContent=warning||''
  dialog.classList.toggle('danger',!!warning)
  const input=dialog.querySelector('input')
  input.hidden=!label
  input.placeholder=label||''
  input.value=initial
  input.setAttribute('aria-label',label||t('입력'))
  labelIcon($('#ok'),glyph,verb)
  dialog.returnValue=''
  dialog.showModal()
  if(label)input.focus()
  else $('#cancel').focus()
  return new Promise(resolve=>{dialog.onclose=()=>{
    dialog.onclose=null
    const target=previous?.isConnected&&previous.offsetParent?previous:$('#branches')
    target.focus({preventScroll:true})
    resolve(dialog.returnValue==='ok'?input.value:null)
  }})
}
$('#cancel').onclick=()=>dialog.close()
$('#ok').onclick=()=>dialog.close('ok')
function editDraft(field,row,value){
  if(!state)return
  const draft=field?{field,oid:row?.oid||'',key:row?.key||'',value}:null
  call('draft',{draft}).catch(()=>{})
}
function resumeDraft({field,oid,key,value}){
  if(['branches','byBranch','byUser','byPath','byDate'].includes(field)){
    $('#'+field).click()
    const inputs=popup.querySelectorAll('input')
    const values=value.split('\n')
    inputs.forEach((input,i)=>{input.value=values[i]||'';input.oninput?.()})
    draftPopup=true
    return
  }
  if(field==='revision')return safe(()=>revision(value))()
  const labels={branch:'브랜치 이름',tag:'태그 이름',worktree:'새 워크트리의 브랜치 이름',commit:'커밋 메시지',amend:'커밋 메시지'}
  const row=key?state.refs.find(r=>r.key===key&&r.oid===oid):state.rows.find(r=>r.oid===oid)||
    (state.head===oid?{oid}:null)
  if(row&&Object.hasOwn(labels,field))safe(change(field,row,t(labels[field]),value))()
}
async function draftInput(field,row,title,text,label,initial){
  const owner=state
  const pending=ask(title,text,label,initial)
  const input=dialog.querySelector('input')
  input.oninput=()=>editDraft(field,row,input.value)
  const value=await pending
  input.oninput=null
  if(state===owner)editDraft()
  return value
}
function change(action,row,label,draft){
  return async()=>{
    acting=true
    try{await execute()}finally{acting=false}
  }
  async function execute(){
    const stamp=state.stamp
    const target=[row?.key||row?.title,row?.oid].filter(Boolean).join(' · ')
    const value=label?await draftInput(action,row,label,target,label,draft??(['commit','amend'].includes(action)?'feat:: ':'')):''
    if(value===null||stamp!==state?.stamp)return
    close()
    const ticket=await call('prepare',{action,oid:row?.oid||'',key:row?.key||'',value})
    if(stamp!==state?.stamp)return
    if(ticket.upToDate)return notice(ticket.summary)
    const external=action==='checks'
    const current=state.current||'HEAD'
    const details=t('현재  ')+current+' · '+state.head+t('\n저장소  ')+ticket.path+'\n\n'+ticket.command
    const title=action==='merge'?mergeParts(row.name,current).join(''):operations()[action][0]
    if(await ask(title+t(' 확인'),ticket.summary,null,'',action,details)===null||stamp!==state?.stamp)return
    notice(t('실행 중…'))
    if(external){
      const {checks}=await call('apply',{token:ticket.token})
      if(stamp===state?.stamp){output('PR · CI · '+row.oid.slice(0,9),checks);notice(t('GitHub 조회 완료'))}
      return
    }
    try{await call('apply',{token:ticket.token})}finally{await load(action==='delete'&&row.key===scope?'':scope)}
    notice(t('Git 작업 완료 · ')+ticket.summary)
  }
}
async function copy(text){
  close()
  try{await navigator.clipboard.writeText(text);notice(t('복사했습니다.'))}
  catch{
    const input=el('textarea')
    input.value=text
    document.body.append(input)
    input.select()
    const copied=document.execCommand('copy')
    input.remove()
    if(!copied) output(t('직접 선택하여 복사'),text)
    else notice(t('복사했습니다.'))
  }
}
const footer=$('footer'), viewer=$('footer pre')
let expanded=false,folded=false,layoutMode='auto',diffRows,chosenHeight,drag,restoreAt
const grip=el('div',undefined,'grip')
grip.tabIndex=0
grip.setAttribute('role','separator')
grip.setAttribute('aria-orientation','horizontal')
footer.prepend(grip)
function sizeFooter(){
  if(footer.hidden||expanded)return
  const space=Math.max(0,innerHeight-$('main').getBoundingClientRect().top)
  const min=Math.min(128,Math.floor(space*.58)),max=Math.max(min,space-92)
  const height=Math.max(min,Math.min(max,chosenHeight??innerHeight*.39))
  footer.style.height=height+'px'
  for(const [k,n] of Object.entries({min,max,now:height}))grip.setAttribute('aria-value'+k,Math.round(n))
}
grip.onpointerdown=e=>{
  if(e.button!==0||expanded||drag)return
  grip.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,y:e.clientY,height:footer.offsetHeight}
  document.body.classList.add('dragging')
  e.preventDefault()
}
grip.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  chosenHeight=drag.height+drag.y-e.clientY
  sizeFooter()
}
grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  drag=null
  chosenHeight=footer.offsetHeight
  if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId)
  document.body.classList.remove('dragging')
}
grip.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  chosenHeight=footer.offsetHeight+(e.key==='ArrowUp'?24:-24)
  sizeFooter()
}
function renderDiff(anchor){
  const split=layoutMode==='split'||(layoutMode==='auto'&&expanded&&viewer.clientWidth>=620)
  const pairs=split?pairDiff(diffRows):diffRows.map(row=>[row])
  const panes=Array.from({length:split?2:1},()=>el('div',undefined,'code-pane'))
  const digits=Math.max(2,...diffRows.map(r=>String(Math.max(r.old??0,r.next??0)).length))
  viewer.style.setProperty('--digits',digits+'ch')
  for(const [side,pane] of panes.entries()){
    pane.tabIndex=0
    pane.setAttribute('aria-label',split?(side?t('변경 후'):t('변경 전')):t('통합 보기'))
    const body=el('div',undefined,'code-body')
    pane.append(body)
    const addLine=(r,row,changed=false)=>{
      const line=el('div',undefined,'code-line '+(r?.kind||'gap')+(changed?' changed':''))
      line.source=row
      const nums=el('span',undefined,'numbers')
      for(const n of split?[side?r?.next:r?.old]:[r?.old,r?.next])nums.append(el('span',n??''))
      const code=(split&&(r?.old||r?.next))?r.line.slice(1):r?.line
      line.append(nums,el('span',code??'','code-text'))
      body.append(line)
    }
    for(const pair of pairs){
      const r=pair[side],row=pair[0]||pair[1]
      addLine(r,row,split&&pair[0]?.kind==='del'&&pair[1]?.kind==='add')
      if(pair.some(item=>item?.note))addLine(r?.note?{line:r.note,kind:'meta'}:null,row)
    }
    if(split)pane.onscroll=()=>{const other=panes[1-side];if(other.scrollTop!==pane.scrollTop)other.scrollTop=pane.scrollTop}
  }
  viewer.className='diff-view'+(split?' split':'')
  viewer.replaceChildren(...panes)
  if(anchor){
    const index=pairs.findIndex(pair=>pair.includes(diffRows[anchor.index]))
    const target=pairs[index]
    const source=target?.[0]||target?.[1]
    for(const [i,pane] of panes.entries()){
      const pos=Array.from(pane.firstChild.children).findIndex(node=>node.source===source)
      pane.scrollTop=pos<0?anchor.top:pos*20+anchor.top%20
      pane.scrollLeft=anchor.left[i]??anchor.left[0]
    }
  }
}
function position(){
  const pane=viewer.querySelector('.code-pane')
  if(pane&&diffRows)return {index:diffRows.indexOf(pane.firstChild.children[Math.floor(pane.scrollTop/20)]?.source),top:pane.scrollTop,left:Array.from(viewer.children,p=>p.scrollLeft)}
  if(!diffRows)return {top:viewer.scrollTop,left:[viewer.scrollLeft]}
}
function refreshLayout(){
  const restoring=!expanded&&footer.classList.contains('expanded')&&restoreAt
  const anchor=restoring||position()
  footer.classList.toggle('expanded',expanded)
  $('nav').hidden=folded&&!!$('#diff-tools')
  sizeFooter()
  const shouldSplit=layoutMode==='split'||(layoutMode==='auto'&&expanded&&viewer.clientWidth>=620)
  if(diffRows&&(restoring||viewer.classList.contains('split')!==shouldSplit))renderDiff(anchor)
  for(const b of $('#diff-tools')?.children||[]){
    const [key,glyph]=b.config()
    b.title=key
    b.setAttribute('aria-label',key)
    b.replaceChildren(icon(glyph))
    if(b.mode)b.setAttribute('aria-pressed',String(layoutMode===b.mode))
  }
}
window.addEventListener('resize',refreshLayout)
function toolsForDiff(){
  grip.setAttribute('aria-label',t('비교 창 높이'))
  const tools=el('div')
  tools.id='diff-tools'
  const add=(config,fn,mode)=>{
    const b=button('',()=>{fn();refreshLayout()})
    b.config=config
    b.mode=mode
    tools.append(b)
  }
  add(()=>[folded?t('파일 목록 펼치기'):t('파일 목록 접기'),'tree'],()=>{folded=!folded})
  for(const [mode,title,glyph] of [['auto',t('자동'),'settings'],['unified',t('통합 보기'),'unified'],['split',t('좌우 비교'),'split']])
    add(()=>[title,glyph],()=>{layoutMode=mode},mode)
  add(()=>expanded?[t('복원'),'restore']:[t('확대'),'expand'],()=>{
    if(!expanded)restoreAt=position()
    expanded=!expanded
  })
  $('#caption').prepend(tools)
  refreshLayout()
}
function captionButton(name,label,glyph,action){
  const b=button(label,action)
  b.className='caption-'+name
  b.setAttribute('aria-label',label)
  b.replaceChildren(icon(glyph))
  return b
}
function output(title,text,isDetail=false){
  if(!isDetail){
    ++requestNo
    selected=null
    $('.row.selected')?.classList.remove('selected')
  }
  localFile=null
  changesButton.setAttribute('aria-pressed','false')
  diffRows=null
  restoreAt=null
  viewer.className=''
  expanded=false
  footer.classList.remove('expanded')
  $('nav').hidden=false
  close()
  $('footer').hidden=false
  $('#caption').replaceChildren(el('span',title),captionButton('close',t('닫기'),'cancel',()=>{
    ++requestNo
    footer.hidden=true
    localFile=null
    saveView()
    changesButton.setAttribute('aria-pressed','false')
  }))
  $('nav').replaceChildren()
  $('pre').textContent=text
  sizeFooter()
}
async function detail(row,mode,b,restore=false,view){
  const active=view?.file??(restore&&$('nav .active')?.textContent)
  const anchor=active&&(view?.anchor??position())
  const top=view?.nav??(restore?$('nav').scrollTop:0)
  const full=view?.expanded??(restore&&expanded)
  b??=Array.from(graph.children).find(item=>item.dataset.oid===row.oid)
  selected=row
  detailMode=mode
  const n=++requestNo
  $('.selected')?.classList.remove('selected')
  b?.classList.add('selected')
  const {oid}=row
  const title=oid.slice(0,9)+' · '+({tree:t('리비전 파일'),compare:t('선택 → HEAD'),work:t('선택 → 작업 트리'),commit:row.title})[mode]
  if(!restore)output(title,t('불러오는 중…'),true)
  saveView()
  let data
  try{
    data=(await call('inspect',{oid,mode})).data
  }catch(error){
    if(n===requestNo)output(title,error.message,true)
    return
  }
  if(n!==requestNo)return
  output(title,data.length?'':t('변경 파일 없음'),true)
  expanded=full
  $('.caption-close').before(captionButton('more',t('작업 더보기'),'more',e=>{
    const {left,bottom}=e.currentTarget.getBoundingClientRect()
    commitMenu({clientX:left,clientY:bottom+4,currentTarget:e.currentTarget},row)
  }))
  if(mode!=='tree'&&data.length)toolsForDiff()
  const positions=new Map()
  if(anchor)positions.set(active,anchor)
  let latest,displayed,target
  for(const file of data){
    const item=button(file,async()=>{
      latest=file
      const result=await call('inspect',{oid,file,mode:mode==='tree'?'blob':mode})
      if(n!==requestNo||latest!==file)return
      $('nav .active')?.classList.remove('active')
      item.className='active'
      if(displayed)positions.set(displayed,position())
      restoreAt=null
      displayed=file
      showDiff(result.data,positions.get(file),mode==='tree')
      saveView()
    })
    $('nav').append(item)
    if(file===active)target=item
  }
  $('nav').scrollTop=top
  if(!target&&mode!=='tree')target=$('nav button')
  if(target)await target.onclick()
}
function showDiff(text,anchor,plain=false){
  if(plain||!text||text.replace(/\n$/,'').split('\n',12001).length>12000){
    diffRows=null
    viewer.className=''
    viewer.textContent=text||(!plain?t('표시할 코드 차이가 없습니다.'):'')
    viewer.scrollTop=anchor?.top??0
    viewer.scrollLeft=anchor?.left[0]??0
  }else{
    diffRows=parseDiff(text)
    renderDiff(anchor)
  }
}
function showChanges(view){
  const nav=$('nav')
  if(!localFile){
    output(t('변경 파일'),'')
    expanded=view?.expanded??false
    toolsForDiff()
    changesButton.setAttribute('aria-pressed','true')
  }
  ++requestNo
  const path=view?.file??localFile?.path,kind=view?.kind??localFile?.kind
  const target=state.changes.find(c=>c.path===path&&c.kind===kind)
    ||state.changes.find(c=>c.path===localFile?.path)
  const top=target?(view?.nav??nav.scrollTop):0
  let chosen
  nav.replaceChildren()
  if(!state.changes.length){
    localFile={}
    $('#caption span').textContent=t('변경 파일')
    showDiff(t('변경 파일 없음'),null,true)
    return
  }
  for(const [kind,label] of [['unstaged',t('스테이징 안 됨')],['staged',t('스테이징됨')],['untracked',t('추적되지 않음')]]){
    const files=state.changes.filter(c=>c.kind===kind)
    if(!files.length)continue
    nav.append(el('div',label+' · '+files.length,'group'))
    for(const file of files){
      const {path,status,previousPath}=file
      const title=previousPath?previousPath+' → '+path:path
      const item=button(title,async()=>{
        const n=++requestNo
        const same=localFile?.path===path&&localFile.kind===kind
        localFile=file
        const anchor=view&&file===target?view.anchor:null
        view=null
        nav.querySelector('.active')?.classList.remove('active')
        item.classList.add('active')
        $('#caption span').textContent=label+' · '+title
        if(!same){
          restoreAt=null
          showDiff(t('불러오는 중…'),null,true)
        }
        saveView()
        try{
          const {diff}=await call('changes',{path,kind})
          if(n===requestNo)showDiff(diff,anchor??(same?position():null))
        }catch(error){
          if(n===requestNo)showDiff(error.message,null,true)
        }
      })
      const slash=path.lastIndexOf('/')
      const name=el('span',path.slice(slash+1))
      if(slash>=0)name.append(el('small',path.slice(0,slash)))
      item.className='file'
      item.replaceChildren(el('strong',status,status==='?'?'new':status),name)
      nav.append(item)
      if(file===target)chosen=item
    }
  }
  nav.scrollTop=top
  return (chosen||nav.querySelector('button')).onclick()
}
changesButton.onclick=()=>{if(state)showChanges()}
const interactive=()=>t('대화형 편집기와 충돌 복구가 필요한 작업입니다. 터미널을 이용하세요.')
function createItems(row){
  return [[t('새 브랜치…'),change('branch',row,t('브랜치 이름'))],[t('새 태그…'),change('tag',row,t('태그 이름'))],
    [t('새 워크트리…'),change('worktree',row,t('새 워크트리의 브랜치 이름'))]]
}
function branchMenu(e,r){show(e,branchItems(r))}
function mergeParts(source,target,prefix=''){
  if(!source||!target)return [prefix+t('현재 브랜치에 병합')]
  switch(document.documentElement.lang){
    case 'ko':return [prefix,target,'에 ',source,' 병합']
    case 'zh':return [prefix+'将 ',source,' 合并到 ',target]
    default:return [prefix+'Merge ',source,' into ',target]
  }
}
function branchItems(r){
  const tracking=state.refs.find(item=>item.kind==='remotes'&&item.name===r.upstream)
  const current=state.current||'HEAD', name=r.name
  const other=r.kind!=='heads'?t('로컬 브랜치에서만 가능합니다.'):name===current?t('현재 브랜치입니다.'):''
  const [branch,tag,worktree]=createItems(r)
  const [before,after]=t('{0}에서 새 브랜치…').split('{0}')
  branch[0]=refLabel('add',before,name,after)
  return [
    [r.kind==='heads'?t('체크아웃'):refLabel('switch',t('분리된 HEAD로 체크아웃 → '),name),change(r.kind==='heads'?'switch':'detach',r),r.kind==='heads'?other:''],
    branch,[refLabel('switch',t('체크아웃 후 '),current,t(' 위로 리베이스')),null,t('체크아웃 후 원래 브랜치 메뉴에서 리베이스하세요.')],null,
    [t('현재 브랜치와 비교'),()=>detail(r,'compare')],[t('작업 트리로 차이점 표시'),()=>detail(r,'work')],null,
    [refLabel('rebase','',current,' → ',name,t(' 위로 리베이스')),change('rebase',r)],
    [refLabel('merge',...mergeParts(name,current)),change('merge',r)],null,worktree,null,
    ...(tracking?[sub(refLabel('branch',t('추적된 브랜치 '),tracking.name),()=>branchItems(tracking))]:[]),
    ...pullItems(r),null,[t('로컬 브랜치 삭제…'),change('delete',r),other],null,
    [refLabel('history',t('로그 보기 · '),name),()=>load(r.key)],tag,
    [t('현재 브랜치에 스쿼시 병합 · 스테이징만'),change('squash',r)]
  ]
}
function pullItems(r){
  const remote=r?.kind==='remotes'?r:state.refs.find(item=>item.kind==='remotes'&&item.name===r?.upstream)
  const reason=state.github&&remote?.name.startsWith('origin/')?'':t('GitHub origin의 원격 브랜치를 선택하세요.')
  const source=remote?.name||t('원격'),target=state.current||'HEAD'
  return [[refLabel('pull',t('풀 · '),target,' → ',source,t(' 위로 리베이스')),change('pullRebase',remote),reason],
    [refLabel('pull',...mergeParts(source,target,t('풀 · '))),change('pullMerge',remote),reason]]
}
async function revision(initial=''){
  const q=await draftInput('revision',null,t('체크아웃'),t('로드된 커밋 또는 태그'),t('해시 또는 태그 이름'),initial)
  if(!q)return
  const items=state.refs.filter(r=>r.kind==='tags'&&r.name===q)
  const rows=items.length?items:state.rows.filter(r=>r.oid.startsWith(q))
  if(rows.length!==1)throw Error(t('하나의 대상만 지정하세요.'))
  await change('detach',rows[0])()
}
function projectReport({path,rows,failed,updated}){
  const count=updated??rows.filter(r=>!r.reason).length
  const title=(updated===undefined?t('FF 대상'):t('FF 완료'))+' '+count+' · '+t('제외')+' '+(rows.length-count)
  const lines=[path,...failed.map(name=>name+' · '+t('원격 가져오기 실패')),'']
  for(const row of rows){
    const name=(row.current?'* ':'')+row.name
    const source=row.tracking?' ← '+row.tracking.replace(/^refs\/remotes\//,''):''
    const status=row.reason||'FF '+row.from.slice(0,10)+' → '+row.to.slice(0,10)
    lines.push(name+source+' · '+status)
  }
  return {title,text:lines.join('\n')}
}
async function updateProject(){
  if(acting||loading)return
  const before=state, repoId=state.id
  const title=t('프로젝트 업데이트…')
  acting=true
  let refresh=false, report
  try{
    if(await ask(title,t('모든 원격 브랜치를 가져온 뒤 로컬 변경 대상을 미리 봅니다.'),null,'','',state.current||'HEAD')===null||before!==state)return
    refresh=true
    notice(t('원격 브랜치 가져오는 중…'))
    const preview=await call('project',{repoId})
    if(before!==state)return
    report=projectReport(preview)
    if(preview.token){
      if(await ask(title,report.title,null,'','project',report.text)===null||before!==state)return
      notice(t('실행 중…'))
      report=projectReport(await call('apply',{repoId,token:preview.token,project:true}))
    }
  }finally{
    acting=false
    if(refresh&&before===state)await load(scope)
  }
  if(state?.id===repoId){
    output(title,report.text)
    notice(report.title)
  }
}
function branchPopup(e){
  if(!state)return
  const head={oid:state.head}
  const [branch,tag,worktree]=createItems(head)
  show(e,[sub(t('현재 브랜치 갱신'),()=>pullItems(state.refs.find(r=>r.key==='refs/heads/'+state.current))),
    [t('프로젝트 업데이트…'),updateProject],
    [t('커밋 · 스테이징된 변경…'),change('commit',head,t('커밋 메시지'))],[t('푸시…'),change('push',head)],null,branch,worktree,
    [t('태그 또는 리비전 체크아웃…'),()=>revision()],tag,null])
  const actions=[...popup.children]
  const search=el('input'), result=el('div')
  search.placeholder=t('브랜치 검색 및 액션')
  search.setAttribute('aria-label',search.placeholder)
  popup.prepend(search)
  popup.append(result)
  popup.anchor={x:10,y:36}
  placeMenus()
  search.oninput=()=>{
    collapse()
    const q=search.value.trim().toLowerCase()
    const matches=q?actions.filter(item=>item.textContent.toLowerCase().includes(q)):actions
    tree(result,q,true)
    if(q&&matches.length&&result.childElementCount)matches.push(actions.at(-1))
    for(const item of actions)item.remove()
    result.before(...matches)
  }
  search.oninput()
  search.focus()
}
function commitMenu(e,row){
  const {oid}=row, tip=oid===state.head?'':t('현재 HEAD에서만 가능합니다.')
  const parent=state.rows.find(r=>r.oid===row.parents?.[0])
  const child=state.rows.find(r=>r.parents.includes(oid))
  function jump(r){
    $('#query').value=''
    user=fromDate=toDate=''
    render()
    const b=graph.children[state.rows.indexOf(r)]
    b.scrollIntoView({block:'center'})
    return detail(r,'commit',b)
  }
  const [branch,tag,worktree]=createItems(row)
  show(e,[[t('리비전 번호 복사'),()=>copy(oid)],
    [t('패치 생성…'),async()=>{
      const n=requestNo,patch=++patchNo
      const stale=()=>patch!==patchNo||n!==requestNo||!Array.from(graph.children).some(item=>item.dataset.oid===oid)
      let data
      try{data=(await call('inspect',{mode:'patch',oid})).data}
      catch(error){if(!stale())throw error;return}
      if(stale())return
      if(!data)throw Error(t('패치를 만들 수 없는 커밋입니다.'))
      output(t('패치 미리 보기'),data)
      $('.caption-close').before(button(t('파일 저장'),()=>orca.files.saveAs({suggestedName:oid.slice(0,9)+'.patch',data})))
    }],[t('Cherry-Pick'),change('pick',row)],null,
    [t('리비전 체크아웃'),change('detach',row)],[t('리비전에서 저장소 탐색'),()=>detail(row,'tree')],
    [t('HEAD 버전과 비교'),()=>detail(row,'compare')],[t('로컬과 비교'),()=>detail(row,'work')],null,
    sub(t('현재 브랜치를 여기로 재설정…'),()=>[[t('소프트 · 스테이징 유지'),change('soft',row)],[t('혼합 · 스테이징 해제'),change('mixed',row)]]),
    [t('커밋 되돌리기'),change('revert',row)],[t('커밋 실행 취소…'),change('undo',row),tip],null,
    [t('커밋 메시지 편집…'),change('amend',row,t('커밋 메시지')),tip],
    [t('커밋 삭제'),change('drop',row)],[t('여기부터 대화형 리베이스'),null,interactive()],
    [t('여기까지의 내용을 모두 푸시…'),change('push',row)],null,
    ...state.refs.filter(r=>r.oid===oid).map(r=>sub(refLabel('branch',t('브랜치 · 태그  '),r.name),()=>branchItems(r))),
    branch,tag,null,
    [t('하위 커밋으로 이동'),()=>jump(child),child?'':t('로드된 하위 커밋 없음')],
    [t('상위 커밋으로 이동'),()=>jump(parent),parent?'':t('로드된 상위 커밋 없음')],null,
    [t('브라우저에서 보기 ↗'),()=>orca.shell.openExternal(state.github+'/commit/'+oid),state.github?'':t('GitHub origin이 필요합니다.')],null,
    worktree,[t('현재 브랜치에 스쿼시 병합 · 스테이징만'),change('squash',row)],
    [t('에이전트 컨텍스트 복사'),()=>copy([oid,row.title||row.name,row.author].join(' '))],
    [t('PR · CI 상태 조회…'),change('checks',row),state.github?'':t('GitHub origin이 필요합니다.')]
  ])
}
document.addEventListener('pointerdown',e=>{if(!refPopup?.contains(e.target)&&!menus.some(menu=>menu.contains(e.target)))close()})
document.addEventListener('keydown',e=>{if(e.key==='Escape') close()})
$('#filter').oninput=e=>{close();if(state) tree($('#tree'),e.target.value)}
$('#query').oninput=()=>render(false)
function resetFilters(){
  $('#query').value=$('#filter').value=user=fromDate=toDate=''
  return load('','')
}
// 패널 하나와 작업공간·저장소 조합마다 읽기 전용 화면 정보만 보관한다.
const viewKey=id=>'fresh-git-graph.view.v1.'+id.slice(0,40)
const offset=n=>Number.isFinite(n)&&n>=0&&n<=1e8
async function readView(id){
  try{
    await writingView
    const v=await orca.storage.get(viewKey(id))
    if(!v||!['scope','path','query','filter','user','from','to','oid','file','kind']
      .every(k=>typeof v[k]==='string'&&v[k].length<=4096&&!/[\x00-\x1f]/.test(v[k])))return
    if(!['','commit','tree','compare','work','changes'].includes(v.mode)||
      !['auto','split','unified'].includes(v.layout)||typeof v.expanded!=='boolean'||
      typeof v.folded!=='boolean'||![v.height,v.top,v.left,v.aside,v.nav].every(offset))return
    const a=v.anchor
    if(a&&(!offset(a.top)||!Array.isArray(a.left)||a.left.length<1||a.left.length>2||
      !a.left.every(offset)||(a.index!==undefined&&!Number.isInteger(a.index))))return
    return v
  }catch{return}
}
let lastView='',scrollTimer,writingView=Promise.resolve()
function saveView(){
  if(!state||loading)return
  const mode=footer.hidden?'':localFile?'changes':selected?detailMode:''
  const view={
    scope,path:filePath,query:$('#query').value,filter:$('#filter').value,user,from:fromDate,to:toDate,
    oid:selected?.oid||'',mode,kind:localFile?.kind||'',
    file:localFile?.path||(!footer.hidden&&$('nav .active')?.textContent)||'',
    layout:layoutMode,expanded,folded,height:chosenHeight||0,
    top:graph.scrollTop,left:graph.scrollLeft,aside:$('aside').scrollTop,nav:$('nav').scrollTop,
    anchor:mode?position()||null:null
  }
  const key=viewKey(state.id),signature=key+JSON.stringify(view)
  if(lastView===signature||signature.length>16000)return
  lastView=signature
  // 같은 패널의 느린 쓰기가 나중에 저장한 선택을 덮어쓰지 않게 순서를 보장한다.
  writingView=writingView.then(()=>orca.storage.set(key,view)).catch(()=>{
    if(lastView===signature)lastView=''
  })
}
function applyFilters(v){
  $('#query').value=v.query
  $('#filter').value=v.filter
  user=v.user
  fromDate=v.from
  toDate=v.to
  layoutMode=v.layout
  folded=v.folded
  chosenHeight=v.height||undefined
}
async function restoreView(v,id){
  const row=state.rows.find(r=>r.oid===v.oid)??state.refs.find(r=>r.oid===v.oid)
  const button=Array.from(graph.children).find(b=>b.dataset.oid===v.oid)
  if(v.mode==='changes'){
    if(!v.file||state.changes.some(c=>c.path===v.file&&c.kind===v.kind))await showChanges(v)
  }else if(row&&(button||['compare','work'].includes(v.mode))){
    if(v.mode)await detail(row,v.mode,button,false,v)
    else{selected=row;button.classList.add('selected')}
  }
  if(id!==generation)return
  graph.scrollTop=v.top
  graph.scrollLeft=v.left
  $('aside').scrollTop=v.aside
}
document.addEventListener('input',e=>{
  if(e.target.matches('#filter,#query'))saveView()
  if(popup.contains(e.target)&&['branches','byBranch','byUser','byPath','byDate'].includes(menuOrigin?.id)){
    draftPopup=true
    editDraft(menuOrigin.id,null,Array.from(popup.querySelectorAll('input'),i=>i.value).join('\n'))
  }
})
document.addEventListener('click',()=>queueMicrotask(saveView))
document.addEventListener('scroll',e=>{
  if(!e.target.matches?.('#graph,aside,nav,footer pre,.code-pane'))return
  if(!scrollTimer){
    saveView()
    scrollTimer=setTimeout(()=>{scrollTimer=null;saveView()},100)
  }
},true)
window.addEventListener('pagehide',saveView)
grip.addEventListener('lostpointercapture',saveView)
grip.addEventListener('keydown',saveView)
function resetWorkspace(){
  saveView()
  clearTimeout(scrollTimer)
  scrollTimer=null
  hideRefs()
  scope=filePath=user=fromDate=toDate=''
  $('#query').value=$('#filter').value=''
  layoutMode='auto'
  folded=expanded=false
  chosenHeight=undefined
  state=null
  clearDetail()
  graph.replaceChildren()
  $('#tree').replaceChildren()
  $('#abort').hidden=changesButton.hidden=true
  $('#branches').textContent=t('⑂ 브랜치 ▾')
  return load('','',true)
}
function filterRows(rows,text,author,from,to){
  return rows.filter(row=>{
    if(author&&row.author!==author)return false
    const day=new Date(row.time*1000).toLocaleDateString('sv-SE')
    if((from&&day<from)||(to&&day>to))return false
    return (row.title+' '+row.oid).toLowerCase().includes(text.toLowerCase().trim())
  })
}
function choose(e,title,items,apply){
  show(e,[])
  const search=el('input'), result=el('div')
  search.placeholder=title+t(' 검색')
  popup.append(search,button(t('전체 · ')+title+t(' 해제'),()=>{close();return apply('')}),result)
  search.oninput=()=>{
    result.replaceChildren()
    for(const [key,label] of items){
      if(label.toLowerCase().includes(search.value.toLowerCase()))
        result.append(button(label,()=>{close();return apply(key)}))
    }
    if(result.childElementCount)result.prepend(el('hr'))
  }
  search.oninput()
  search.focus()
}
$('#byBranch').onclick=e=>{
  if(state)choose(e,t('브랜치'),state.refs.filter(r=>r.kind!=='tags').map(r=>[r.key,r.name]),load)
}
$('#byUser').onclick=e=>{
  if(state)choose(e,t('사용자'),[...new Set(state.rows.map(r=>r.author))].sort().map(name=>[name,name]),v=>{user=v;render()})
}
$('#byDate').onclick=e=>{
  show(e,[])
  const fields=[fromDate,toDate].map((v,i)=>{
    const label=el('label',i?t('종료일 (포함)'):t('시작일 (포함)')),input=el('input')
    input.type='date'
    input.value=v
    label.append(input)
    popup.append(label)
    return input
  })
  popup.append(button(t('적용'),()=>{
    const [a,b]=fields.map(input=>input.value)
    if(a&&b&&a>b)throw Error(t('날짜 범위를 확인하세요.'))
    fromDate=a
    toDate=b
    close()
    render()
  }),button(t('날짜 해제'),()=>{fromDate=toDate='';close();render()}))
}
$('#byPath').onclick=e=>{
  show(e,[])
  const input=el('input')
  input.placeholder=t('파일 또는 폴더 · 예) src/views')
  input.value=filePath
  const apply=button(t('변경 파일 기준 적용'),()=>{
    return load(scope,input.value.replaceAll('\\','/').replace(/\/+$/,''))
  })
  input.onkeydown=event=>{if(event.key==='Enter')apply.click()}
  popup.append(input,apply,button(t('경로 해제'),()=>load(scope,'')))
  input.focus()
}
$('#refresh').onclick=safe(()=>load(scope))
$('#all').onclick=safe(resetFilters)
$('#branches').onclick=branchPopup
$('#abort').onclick=safe(change('abort'))
const languageNames={en:'English',ko:'한국어',zh:'简体中文'}
const root=document.documentElement
root.dataset.theme='dark'
$('#settings').onclick=e=>{
  show(e,[])
  const heading=el('h3',t('설정'))
  const tabs=el('div')
  tabs.setAttribute('role','tablist')
  const tab=button(t('언어'),()=>selectTab(list))
  const themeTab=button(t('테마'),()=>selectTab(themes))
  const updates=button(t('업데이트'),()=>selectTab(box))
  updates.prepend(icon('refresh'))
  tabs.append(tab,themeTab,updates)
  const box=el('div',undefined,'updates')
  box.hidden=true
  const toggle=button(t('자동 업데이트'),async()=>{
    const enabled=toggle.getAttribute('aria-checked')!=='true'
    toggle.disabled=true
    try{
      await orca.storage.set('autoInstallStable',enabled)
      toggle.setAttribute('aria-checked',String(enabled))
      if(enabled)await refresh('auto')
      else if(local){
        run.title=t('지금 확인')
        labelIcon(run,'refresh',run.title)
      }
    }catch{status.textContent=t('설정을 저장하지 못했습니다.')}
    finally{toggle.disabled=false}
  })
  toggle.setAttribute('role','switch')
  toggle.setAttribute('aria-checked','false')
  const current=el('strong','—'), latest=el('strong','—'),status=el('div')
  status.setAttribute('role','status')
  let local=false
  const run=button(t('지금 업데이트'),()=>refresh(local&&toggle.getAttribute('aria-checked')!=='true'?'check':'install'))
  run.prepend(icon('refresh'))
  const row=(key,value)=>{
    const line=el('div',key)
    line.append(value)
    return line
  }
  box.append(row(t('현재 버전'),current),row(t('최신 버전'),latest),toggle,
    el('small',t('켜면 즉시, 패널을 열 때와 6시간마다 Kor-Fresh GitHub 정식판을 확인하고 새 버전을 자동 설치합니다. 폴더 설치는 공식 Git 설치로 전환되며 Orca 승인이 필요할 수 있습니다.')),run,status)
  async function refresh(mode){
    toggle.disabled=run.disabled=true
    latest.textContent=t('확인 중…')
    status.textContent=t('확인 중…')
    try{
      const data=await call('updates',{mode})
      current.textContent=data.version+(data.current?' · '+data.current.slice(0,8):'')
      local=data.local
      run.title=local&&toggle.getAttribute('aria-checked')!=='true'?t('지금 확인'):t('지금 업데이트')
      labelIcon(run,'refresh',run.title)
      latest.textContent=data.next?data.next.version+' · '+data.next.tag+' · '+data.next.sha.slice(0,8):t('조회 불가')
      status.textContent=({local:t('이 설치 출처에서는 자동 설치할 수 없습니다.'),
        retry:t('자동 설치가 완료되지 않았습니다. 지금 업데이트로 다시 시도하세요.'),
        blocked:t('버전 또는 이력이 달라 업데이트를 중단했습니다.'),latest:t('최신 버전입니다.'),
        available:t('업데이트할 수 있습니다.'),busy:t('작업 중입니다. 잠시 후 다시 시도하세요.'),
        limited:t('GitHub 조회 한도에 도달했습니다. 잠시 후 다시 확인하세요.'),
        done:t('업데이트 완료'),approval:t('터미널에서 실행 후 새 권한을 검토하세요.')})[data.status]||t('연결 또는 설치 실패. 네트워크와 Orca CLI를 확인하세요.')
      if(data.cached)status.prepend(el('strong',t('저장된 조회 결과')))
      if(data.retryAt)status.append(el('div',t('다시 확인 가능')+' · '+new Date(data.retryAt).toLocaleTimeString(document.documentElement.lang)))
      if(data.command)status.append(el('code',data.command))
    }catch{latest.textContent=t('조회 불가');status.textContent=t('연결 또는 설치 실패. 네트워크와 Orca CLI를 확인하세요.')}
    finally{toggle.disabled=run.disabled=false;placeMenus()}
  }
  async function selectTab(active){
    for(const [item,panel] of [[tab,list],[themeTab,themes],[updates,box]]){
      item.setAttribute('role','tab')
      item.setAttribute('aria-selected',String(panel===active))
      panel.hidden=panel!==active
    }
    placeMenus()
    if(active===box&&!run.disabled){
      toggle.disabled=true
      toggle.setAttribute('aria-checked',String(await orca.storage.get('autoInstallStable')===true))
      await refresh('check')
    }
  }
  function choices(label,items,current,change){
    const group=el('div')
    group.setAttribute('role','radiogroup')
    group.setAttribute('aria-label',label)
    for(const [key,title] of Object.entries(items)){
      const option=button(title,async()=>{
        await change(key)
        group.querySelector('[aria-checked=true]')?.setAttribute('aria-checked','false')
        group.querySelector('svg')?.remove()
        option.setAttribute('aria-checked','true')
        option.prepend(icon('check'))
      })
      option.setAttribute('role','radio')
      option.setAttribute('aria-checked',String(key===current))
      if(key===current)option.prepend(icon('check'))
      group.append(option)
    }
    return group
  }
  const list=choices(t('언어'),{auto:t('자동')+' · '+languageNames[systemLanguage()],...languageNames},preference,async key=>{
    try{await orca.storage.set('language',key)}
    catch{throw Error(t('언어 설정 저장 실패'))}
    preference=key
    localize()
    await load(scope)
  })
  const themes=choices(t('테마'),{auto:t('자동 (시스템)'),light:t('라이트'),dark:t('다크')},root.dataset.theme,async key=>{
    try{await orca.storage.set('theme',key)}
    catch{throw Error(t('설정을 저장하지 못했습니다.'))}
    root.dataset.theme=key
  })
  popup.append(heading,tabs,list,themes,box)
  popup.anchor={x:innerWidth,y:$('#settings').getBoundingClientRect().bottom}
  selectTab(list)
  list.querySelector('[aria-checked=true]').focus()
}
safe(async()=>{
  let failed=''
  try{
    const saved=await orca.storage.get('theme')
    if(['auto','light','dark'].includes(saved))root.dataset.theme=saved
  }catch{failed=t('테마 설정 읽기 실패')}
  try{
    const saved=await orca.storage.get('language')
    if(Object.hasOwn(languageNames,saved))preference=saved
  }catch{failed=t('언어 설정 읽기 실패')}
  localize()
  const poll=async()=>{
    if(acting||loading||syncing||drag||dialog.open||!popup.hidden)return
    try{
      if(await orca.storage.get('autoInstallStable')!==true)return
      const result=await call('updates',{mode:'auto'})
      if(['approval','failed','retry','blocked'].includes(result.status))notice(t('설정의 업데이트 탭을 확인하세요.'),true)
    }catch{notice(t('설정의 업데이트 탭을 확인하세요.'),true)}
  }
  orca.on('workspace.changed',safe(({context}={})=>{
    if(context?.workspaceId&&context.workspaceId===state?.workspaceId)return
    return resetWorkspace()
  }))
  document.addEventListener('visibilitychange',syncRepository)
  window.addEventListener('focus',syncRepository)
  setInterval(syncRepository,3000)
  try{await load('','',true)}finally{
    poll()
    setInterval(poll,6*60*60*1000)
  }
  if(failed)notice(failed,true)
})()
