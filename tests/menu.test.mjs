import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

// 미리보기와 같은 HTML 패널에서 요청만 가로채 실제 저장소와 분리한다.
function bridge(){
  const rows=['first','second','third'].map((title,i)=>({
    title,oid:'abcdef'+i,parents:i<2?['abcdef'+(i+1)]:[],time:1700000000-i,author:'Demo'
  }))
  const refs=['main','topic'].map((name,i)=>({name,key:'refs/heads/'+name,kind:'heads',oid:rows[i].oid}))
  const special='한글-$&-$$-$1-{0}'
  refs.push({name:special,key:'refs/heads/'+special,kind:'heads',oid:rows[2].oid},
    {name:'origin/remote',key:'refs/remotes/origin/remote',kind:'remotes',oid:rows[2].oid})
  return {patches:new Map(),locale:'ko',storage:{async get(){},async set(){}},
    on(name,fn){this[name]=fn},requests:[],plugin:{async request(_,q){
    if(q.type==='poll')return {changed:false}
    if(orca.scenario)return orca.scenario(q)
    if(q.type==='draft')return {done:true}
    if(q.type==='load'&&orca.reload){orca.reload.started=true;await orca.reload.promise}
    if(q.mode==='patch'){
      const pending=Promise.withResolvers()
      orca.patches.set(q.oid,pending)
      return pending.promise
    }
    if(q.type==='load')return {id:'sample',workspaceId:'sample',rows,refs,head:rows[0].oid,current:'main',changes:[],stamp:'v1'}
    if(q.type==='inspect')return {data:[]}
    orca.requests.push(q)
    if(q.type==='prepare')return {token:'demo',summary:q.oid,path:'demo',command:q.action}
    return {error:'모의 실행 실패'}
  }}}
}

const branches=['main','feature/work-report-thursday-week','feature/meal-status-input-performance','origin/main']
async function exercise(branches){
  const result={}
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
  $('#query').value='first'
  $('#query').dispatchEvent(new Event('input'))
  await orca['workspace.changed']({context:{workspaceId:'sample'}})
  result.sameWorkspace=$('#query').value
  $('#query').value=''
  render()
  const context=node=>node.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}))
  const labels=menu=>[...menu.querySelectorAll('button')].map(b=>b.textContent.trim())
  const find=pattern=>[...popup.querySelectorAll('button')].find(b=>pattern.test(b.textContent))
  const selection=()=>[...graph.querySelectorAll('.selected .title')].map(b=>b.textContent)
  const restored=()=>({selection:selection(),target:!!$('.git-context-target'),hidden:popup.hidden})
  const selectFirst=()=>graph.children[0].onclick()
  // 가상 시간에서는 브라우저의 다음 프레임까지 close 이벤트가 보류될 수 있다.
  // 수동으로 보낸 close 뒤에 지연된 기본 이벤트가 다음 대화상자에 전달되는 것을 막는다.
  dialog.addEventListener('close',e=>{if(e.isTrusted)e.stopImmediatePropagation()},true)
  const respond=id=>{
    if(!dialog.open)return
    $(id).click()
    if(!dialog.open)dialog.dispatchEvent(new Event('close'))
  }
  const escape=()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
  $('#branches').click()
  result.projectMenu=labels(popup).slice(0,2)
  const calls=[]
  orca.scenario=q=>{
    calls.push(q.type)
    if(q.type==='project')return {token:'preview',path:'sample',failed:[],rows:[
      {name:'main',current:true,tracking:'refs/remotes/one/main',from:'aaa',to:'bbb'},
      {name:'topic',reason:'이력 분기'}]}
    if(q.type==='load')return state
    throw Error(q.type)
  }
  find(/^프로젝트 업데이트/)?.click()
  respond('#ok')
  await tick()
  result.preview=dialog.querySelector('pre').textContent
  respond('#cancel')
  await tick()
  result.projectCalls=calls
  delete orca.scenario
  await selectFirst()
  context(graph.children[1])
  result.commit=labels(popup)
  const separator=find(/상위 커밋으로 이동/)?.nextElementSibling
  result.separator=[separator?.tagName,separator?.nextElementSibling?.textContent]
  result.undoDisabled=find(/커밋 실행 취소/)?.disabled
  result.during=selection()
  result.highlight=[...graph.children].map(b=>b.classList.contains('git-context-target'))
  find(/재설정/)?.click()
  result.reset=labels($('.submenu')||popup)
  escape()
  result.escape=restored()

  const topic=$('#tree button[title^="topic"]')
  result.translated=[]
  result.special=[]
  for(const lang of ['en','zh','ko']){
    preference=lang
    localize()
    context(topic)
    result.translated.push(labels(popup))
    escape()
    context($('#tree button[title^="한글"]'))
    result.special.push(labels(popup)[1])
    escape()
  }
  const name='feature/suggestion-reply-badges'
  const ref={name,key:'refs/heads/'+name,kind:'heads',oid:'abcdef2',upstream:'origin/'+name}
  state.refs.push(ref,{...ref,name:ref.upstream,kind:'remotes',key:'refs/remotes/'+ref.upstream})
  result.layout=[]
  for(const lang of ['ko','en','zh']){
    preference=lang
    localize()
    for(const width of [280,210]){
      for(const current of ['main','feature/another-long-branch-name']){
        state.current=current
        if(width===280){
          context(graph.children[2])
          find(/suggestion-reply/).click()
        }else branchMenu({currentTarget:topic,clientX:0,clientY:0},ref)
        const menu=$('.submenu')||popup
        menu.style.width=width+'px'
        const buttons=[...menu.querySelectorAll('button')]
        const names=[...buttons[6].querySelectorAll('bdi')]
        const clipped=node=>node.scrollWidth>node.clientWidth+1
        const fits=buttons.every(b=>b.querySelector('svg')&&
          [...b.querySelectorAll('span')].every(s=>!clipped(s))&&
          [...b.querySelectorAll('bdi')].every(n=>n.clientWidth>0&&
            getComputedStyle(n).textOverflow==='ellipsis'&&(n.textContent!=='main'||!clipped(n)))&&
          b.title.startsWith(b.textContent)&&b.getAttribute('aria-label')===b.textContent)
        result.layout.push([lang,width,current,fits,names.map(n=>[n.textContent,clipped(n),getComputedStyle(n).textOverflow])])
        menu.style.width=''
        escape()
      }
    }
  }
  preference='ko'
  localize()
  state.current='main'
  context(graph.children[2])
  find(/suggestion-reply/).click()
  $('.submenu').querySelectorAll('button')[6].querySelector('bdi').click()
  await tick()
  result.longMerge=[orca.requests.at(-1)?.key,$('#heading').textContent]
  respond('#cancel')
  await tick()
  state.refs.splice(-2)
  context(topic)
  result.branch=labels(popup)
  result.branchTarget=topic.classList.contains('git-context-target')&&document.querySelectorAll('.git-context-target').length===1
  const merge=find(/^(?!.*스쿼시).*병합/)?.onclick()
  await tick()
  result.merge=orca.requests.at(-1)
  result.confirmMerge=dialog.open
  respond('#cancel')
  await merge
  result.cancel=restored()
  result.cancelApplied=orca.requests.some(q=>q.type==='apply')
  const latestCalls=[]
  orca.scenario=q=>{
    latestCalls.push(q.type)
    return {upToDate:true,summary:'최신 상태 · 로컬 브랜치 · topic'}
  }
  await change('merge',state.refs.find(r=>r.key==='refs/heads/topic'))()
  result.latest=[latestCalls,dialog.open,$('#notice').textContent]
  delete orca.scenario

  async function confirm(node,pattern){
    context(node)
    const action=find(pattern)?.onclick?.()
    await tick()
    const {key,oid,action:verb}=orca.requests.at(-1)
    const info=[verb,key,oid,dialog.open,$('#warning').textContent]
    respond('#cancel')
    await action
    return info
  }
  result.checkout=await confirm(topic,/^체크아웃/)
  const remote=$('#tree button[title^="origin/remote"]')
  context(remote)
  result.remoteLabel=labels(popup)[0]
  result.remote=await confirm(remote,/체크아웃/)
  result.undo=await confirm(graph.children[0],/커밋 실행 취소/)
  result.push=await confirm(graph.children[1],/여기까지/)
  context(topic)
  const branch=find(/새 브랜치/)?.onclick?.()
  $('dialog input').value='topic-copy'
  respond('#ok')
  await tick()
  result.newBranch=orca.requests.at(-1)
  respond('#cancel')
  await branch

  async function failPick(move){
    const previous=graph.children[1]
    context(previous)
    const pick=find(/Cherry-Pick|체리픽/)?.onclick()
    await tick()
    result.pick=orca.requests.at(-1)
    orca.reload=Promise.withResolvers()
    respond('#ok')
    await tick()
    if(move)$('#query').focus()
    orca.reload.resolve()
    await pick
    const reloaded=orca.reload.started&&!previous.isConnected
    orca.reload=null
    const active=document.activeElement
    return [reloaded,active.dataset.oid||active.id||active.tagName]
  }
  result.focus=await failPick(false)
  result.error=$('#notice').textContent
  result.failure=restored()
  result.searchFocus=await failPick(true)

  // 두 패치의 완료 시점을 따로 제어해 먼저 끝난 응답의 일시적인 노출도 검사한다.
  const patch=i=>{
    context(graph.children[i])
    return find(/패치 생성/).onclick()
  }
  async function finish(i,request){
    const oid='abcdef'+i
    orca.patches.get(oid).resolve({data:'patch-'+oid})
    await request
    const text=$('#details pre').textContent
    return [text.startsWith('patch-')?text:null,labels($('#caption')).includes('파일 저장')]
  }
  result.races=[]
  for(const first of [0,1]){
    await selectFirst()
    const requests=[patch(0),patch(1)]
    result.races.push([await finish(first,requests[first]),await finish(1-first,requests[1-first])])
  }
  await selectFirst()
  const pending=patch(0)
  await graph.children[2].onclick()
  result.stale=[await finish(0,pending),selection(),$('#caption').textContent]

  await selectFirst()
  context(graph.children[1])
  await $('#refresh').onclick()
  result.refresh=restored()
  await selectFirst()
  context(graph.children[1])
  $('#query').value='first'
  $('#query').dispatchEvent(new Event('input'))
  result.filter=restored()
  escape()
  context($('#tree button[title^="topic"]'))
  $('#filter').value='main'
  $('#filter').dispatchEvent(new Event('input'))
  result.branchFilter=restored()
  $('#query').value='third'
  $('#query').dispatchEvent(new Event('input'))
  result.excluded=[selection(),$('footer').hidden,graph.querySelector('.title')?.textContent]

  // 12월 29일처럼 네 브랜치가 한 커밋에 있고 현재 브랜치가 목록 맨 앞이 아닌 경우다.
  $('#query').value=''
  state.current=branches[1]
  state.refs=branches.map(name=>{
    const kind=name.startsWith('origin/')?'remotes':'heads'
    return {kind,name,key:'refs/'+kind+'/'+name,oid:state.head}
  })
  render(false)
  const cell=graph.querySelector('.refs')
  const visibleItems=()=>[...document.querySelectorAll('.ref-popup .ref-item')].filter(item=>item.checkVisibility())
  const items=()=>visibleItems().map(item=>[item.dataset.kind,item.textContent.trim()])
  cell.dispatchEvent(new MouseEvent('mouseenter'))
  result.hover=items()
  result.summary=cell.querySelector('.ref-name')?.textContent
  const icons=[...cell.querySelectorAll('.ref-stack [data-kind]')]
  result.icons=icons.map(icon=>icon.dataset.kind)
  const colors=new Map(icons.map(icon=>[icon.dataset.kind,getComputedStyle(icon).color]))
  result.types=new Set(colors.values()).size===3&&visibleItems().every(item=>{
    const icon=item.querySelector('svg')
    return icon&&getComputedStyle(icon).color===colors.get(item.dataset.kind)
  })
  cell.dispatchEvent(new MouseEvent('mouseleave'))
  result.left=items()
  cell.dispatchEvent(new MouseEvent('mouseenter'))
  context(cell)
  result.refMenu=labels(popup).filter(label=>label.startsWith('브랜치 · 태그'))
  result.menuItems=items()
  escape()
  graph.style.flex='0 0 320px'
  fitLanes(graph)
  const boxes=icons.map(icon=>icon.getBoundingClientRect())
  const bounds=cell.getBoundingClientRect()
  result.compact=graph.clientWidth<=320&&boxes.length===5&&boxes.every((box,i)=>
    box.width>0&&box.left>=bounds.left&&box.right<=bounds.right&&
    (!i||box.left>boxes[i-1].left&&box.left<boxes[i-1].right))
  const row=cell.closest('.row')
  $('#query').focus()
  row.focus()
  result.keyboard=[document.activeElement===row,row.tabIndex,items()]
  result.fits=visibleItems().every(item=>{
    const rect=item.getBoundingClientRect()
    return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight&&item.scrollWidth<=item.clientWidth
  })
  row.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
  result.dismissed=items()
  cell.dispatchEvent(new MouseEvent('mouseenter'))
  result.reopened=items()
  $('#query').value='second'
  $('#query').dispatchEvent(new Event('input'))
  result.replaced=[graph.querySelector('.title')?.textContent,items(),!!graph.querySelector('.ref-stack')]
  $('#query').value=''
  state.current='main'
  state.refs=state.refs.slice(0,1)
  render(false)
  const updated=graph.querySelector('.refs')
  updated.dispatchEvent(new MouseEvent('mouseenter'))
  result.updated=items()
  const settings=new Map([['autoUpdate',true]])
  orca.storage={async get(k){return settings.get(k)},async set(k,v){settings.set(k,v)}}
  const modes=[]
  orca.scenario=q=>{
    if(q.type==='updates')modes.push(q.mode)
    return {version:'0.5.0',local:true,status:'latest'}
  }
  $('#settings').click()
  await popup.querySelectorAll('[role=tab]')[2].onclick()
  const toggle=$('.updates [role=switch]')
  result.install=[toggle.getAttribute('aria-checked')]
  await toggle.onclick()
  result.install.push(settings.get('autoInstallStable'))
  await toggle.onclick()
  result.install.push(settings.get('autoInstallStable'),modes)
  return result
}

const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'
function runPanel(t,scenario,arg,saved,draft=null){
  const dir=mkdtempSync(join(tmpdir(),'fresh-menu-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}))
  const read=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8')
  const code=['utils/locale.mjs','components/diff.js','components/lanes.js','components/icons.js','views/panel.js']
    .map(read).join('\n').replace(/^import.*\n/gm,'')
  const page=join(dir,'menu.html')
  const script=`const orca=(${bridge})();orca.draft=${JSON.stringify(draft)};\n${scenario===exercise?'':'(' + setupRestart + ')('+JSON.stringify(saved||[])+');'}\n${code}
    setTimeout(async()=>{
      try{document.body.dataset.result=encodeURIComponent(JSON.stringify(await (${scenario})(${JSON.stringify(arg)})))}
      catch(e){document.body.dataset.error=encodeURIComponent(e.stack)}
    },50)`
  writeFileSync(page,read('views/index.html')
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('views/style.css')+'</style>')
    .replace('<script type="module" src="panel.js"></script>',()=>'<script type="module">'+script+'</script>'))
  const html=execFileSync(chrome,['--headless','--disable-background-networking','--no-first-run',
    '--disable-extensions','--disable-sync','--user-data-dir='+dir,'--window-size=1040,640',
    '--virtual-time-budget=1500','--dump-dom',pathToFileURL(page).href],{encoding:'utf8',windowsHide:true,timeout:60000})
  const encoded=html.match(/data-result="([^"]+)"/)?.[1]
  assert.ok(encoded,decodeURIComponent(html.match(/data-error="([^"]+)"/)?.[1]||'패널 초기화 실패'))
  return JSON.parse(decodeURIComponent(encoded))
}
function setupRestart(saved){
  orca.saved=new Map(saved)
  orca.storage={
    async get(k){return orca.saved.get(k)},
    async set(k,v){orca.saved.set(k,JSON.parse(JSON.stringify(v)))}
  }
  orca.workspace='one'
  orca.scenario=q=>{
    orca.requests.push(q.type)
    if(q.type==='draft'){orca.draft=q.draft;return {done:true}}
    const id=orca.workspace
    const rows=Array.from({length:45},(_,i)=>({title:'item '+i,oid:'abcd'+i,author:'Demo',time:1700000000,parents:[]}))
    const refs=[{kind:'heads',name:'topic',key:'refs/heads/topic',oid:'abcd0'}]
    const changes=['staged','unstaged'].map(kind=>({kind,path:'a.js',status:'M'}))
    if(q.type==='load')return {id,workspaceId:id,rows,refs,draft:orca.draft,head:'abcd0',stamp:id,current:'main',changes}
    const diff='@@ -1,120 +1,120 @@\n'+' sample-diff\n'.repeat(120)
    if(q.type==='changes')return {diff}
    if(q.type==='inspect')return {data:q.file?diff:['a.js','b.js']}
    throw Error(q.type)
  }
}
async function restartScenario(phase){
  const wait=()=>new Promise(resolve=>setTimeout(resolve,150))
  const switchTo=async id=>{
    orca.workspace=id
    await orca['workspace.changed']({context:{workspaceId:id}})
  }
  if(phase==='write'){
    await load('refs/heads/topic','src')
    $('#query').value='item'
    $('#filter').value='top'
    user='Demo'
    fromDate='2020-01-01'
    render()
    await graph.children[4].onclick()
    await $('nav').children[1].onclick()
    $('#diff-tools').children[3].click()
    graph.scrollTop=112
    $('.code-pane').scrollTop=120
    $('.code-pane').dispatchEvent(new Event('scroll'))
    await wait()
    change('branch',state.rows[0],'branch')()
    $('dialog input').value='private-draft'
    $('dialog input').dispatchEvent(new Event('input'))
    await switchTo('one')
    return {memory:orca.draft,draft:$('dialog input').value,open:dialog.open,saved:[...orca.saved]}
  }
  const result={query:$('#query').value,filter:$('#filter').value,scope,filePath,user,fromDate,
    oid:selected?.oid,file:$('nav .active')?.textContent,layoutMode,top:graph.scrollTop,
    offset:$('.code-pane')?.scrollTop,open:dialog.open,kind:localFile?.kind,hidden:footer.hidden}
  if(phase==='remount'){
    result.draft=$('dialog input').value
    $('#cancel').click()
    dialog.dispatchEvent(new Event('close'))
    await wait()
    result.cleared=orca.draft===null
  }
  if(phase==='read'){
    await switchTo('two')
    result.other=[$('#query').value,footer.hidden,scope]
    await switchTo('one')
    result.back=selected?.oid
    await showChanges()
    await $('nav button.file:last-child').onclick()
    await wait()
  }
  if(phase==='local')$('.caption-close').click()
  await wait()
  return {...result,requests:orca.requests,saved:[...orca.saved]}
}
const skipChrome={skip:!existsSync(chrome)&&'Chrome 경로를 CHROME_PATH로 지정하세요'}
test('패널 재시작과 작업공간 격리',skipChrome,t=>{
  const first=runPanel(t,restartScenario,'write')
  assert.equal(first.draft,'private-draft')
  assert.ok(first.open)
  assert.doesNotMatch(JSON.stringify(first.saved),/sample-diff|private-draft|token|command/)
  const live=runPanel(t,restartScenario,'remount',first.saved,first.memory)
  assert.deepEqual([live.open,live.draft,live.cleared],[true,'private-draft',true])
  assert.ok(live.requests.every(type=>['load','inspect','draft'].includes(type)))
  const r=runPanel(t,restartScenario,'read',first.saved)
  assert.deepEqual([r.query,r.filter,r.scope,r.filePath,r.user,r.fromDate,r.oid,r.file,r.layoutMode,r.top,r.offset,r.open],
    ['item','top','refs/heads/topic','src','Demo','2020-01-01','abcd4','b.js','split',112,120,false])
  assert.deepEqual(r.other,['',true,''])
  assert.equal(r.back,'abcd4')
  assert.ok(r.requests.every(type=>['load','inspect','changes'].includes(type)))
  const local=runPanel(t,restartScenario,'local',r.saved)
  assert.equal(local.kind,'staged')
  const closed=runPanel(t,restartScenario,'closed',local.saved)
  assert.ok(closed.hidden)
  const corrupt=runPanel(t,restartScenario,'bad',[[first.saved[0][0],{mode:'apply',query:'wrong'}]])
  assert.deepEqual([corrupt.query,corrupt.hidden,corrupt.requests],['',true,['load']])
})
test('Git 메뉴 패널',skipChrome,async t=>{
  const r=runPanel(t,exercise,branches)
  await t.test('현재 브랜치 갱신과 프로젝트 업데이트 분리 및 미리보기 취소 후 그래프 갱신',()=>{
    assert.deepEqual(r.projectMenu,['현재 브랜치 갱신','프로젝트 업데이트…'])
    assert.match(r.preview,/main ← one\/main · FF aaa → bbb/)
    assert.match(r.preview,/topic · 이력 분기/)
    assert.deepEqual(r.projectCalls,['project','load'])
  })
  await t.test('이전 조회 동의를 자동 설치로 승격하지 않고 새로 켤 때만 즉시 적용',()=>{
    assert.deepEqual(r.install,['false',true,false,['check','auto']])
  })
  await t.test('같은 작업공간 알림은 검색 입력을 지우지 않음',()=>assert.equal(r.sameWorkspace,'first'))
  const refs=[['head','HEAD'],...branches.map((name,i)=>[i===3?'remotes':'heads',name])]
  await t.test('HEAD와 네 브랜치 유형별 아이콘 및 현재 브랜치 대표명',()=>{
    assert.equal(r.summary,branches[1])
    assert.deepEqual(r.icons.slice().sort(),refs.map(([kind])=>kind).sort())
    assert.ok(r.types,'HEAD와 로컬 및 원격 아이콘 색상이 구분되고 팝업과 일치해야 함')
    assert.ok(r.compact,'320px에서도 아이콘이 겹쳐 보이고 잘리지 않아야 함')
  })
  await t.test('마우스와 키보드로 전체 이름을 한 번씩 표시하고 Esc와 행 교체로 닫음',()=>{
    assert.deepEqual(r.hover.slice().sort(),refs.slice().sort())
    assert.deepEqual(r.left,[])
    assert.deepEqual(r.keyboard,[true,0,r.hover])
    assert.ok(r.fits,'팝업의 모든 항목이 화면에 들어와야 함')
    assert.deepEqual(r.dismissed,[])
    assert.deepEqual(r.reopened,r.hover)
    assert.deepEqual(r.replaced,['second',[],false])
    assert.deepEqual(r.updated,[['head','HEAD'],['heads','main']])
  })
  await t.test('배지 우클릭 시 팝업을 닫고 모든 브랜치 메뉴 유지',()=>{
    assert.deepEqual(r.menuItems,[])
    assert.deepEqual(r.refMenu,branches.map(name=>'브랜치 · 태그  '+name))
  })
  await t.test('브랜치 메뉴와 하위 메뉴에서 긴 이름만 생략하고 병합 대상과 확인 문구는 보존',()=>{
    const name='feature/suggestion-reply-badges'
    for(const [lang,width,current,fits,names] of r.layout){
      assert.ok(fits,lang+' '+width+' '+current)
      const source=[name,true,'ellipsis'],target=[current,current!=='main','ellipsis']
      assert.deepEqual(names,lang==='ko'?[target,source]:[source,target])
    }
    assert.deepEqual(r.longMerge,['refs/heads/'+name,'main에 '+name+' 병합 확인'])
  })
  await t.test('커밋 메뉴 이름과 순서',()=>{
    assert.deepEqual(r.commit,[
      '리비전 번호 복사','패치 생성…','Cherry-Pick','리비전 체크아웃','리비전에서 저장소 탐색',
      'HEAD 버전과 비교','로컬과 비교','현재 브랜치를 여기로 재설정…','커밋 되돌리기','커밋 실행 취소…',
      '커밋 메시지 편집…','커밋 삭제','여기부터 대화형 리베이스','여기까지의 내용을 모두 푸시…','브랜치 · 태그  topic',
      '새 브랜치…','새 태그…','하위 커밋으로 이동','상위 커밋으로 이동','브라우저에서 보기 ↗',
      '새 워크트리…','현재 브랜치에 스쿼시 병합 · 스테이징만','에이전트 컨텍스트 복사','PR · CI 상태 조회…'
    ])
  })
  await t.test('커밋 이동과 브라우저 열기 사이 구분선',()=>assert.deepEqual(r.separator,['HR','브라우저에서 보기 ↗']))
  await t.test('특수 문자가 포함된 브랜치 이름을 세 언어에서 그대로 표시',()=>{
    const name='한글-$&-$$-$1-{0}'
    assert.deepEqual(r.special,[`New Branch from ${name}…`,`从 ${name} 新建分支…`,`${name}에서 새 브랜치…`])
  })
  await t.test('로컬 체크아웃과 원격 분리 HEAD, 새 브랜치 원본 구분',()=>{
    assert.deepEqual(r.checkout,['switch','refs/heads/topic','abcdef1',true,''])
    assert.equal(r.remoteLabel,'분리된 HEAD로 체크아웃 → origin/remote')
    assert.deepEqual(r.remote.slice(0,4),['detach','refs/remotes/origin/remote','abcdef2',true])
    const {action,key,oid,value}=r.newBranch
    assert.deepEqual([action,key,oid,value],['branch','refs/heads/topic','abcdef1','topic-copy'])
  })
  await t.test('HEAD 외 실행 취소 금지와 실행 취소·푸시 경고',()=>{
    assert.equal(r.undoDisabled,true)
    assert.deepEqual(r.undo,['undo','','abcdef0',true,'마지막 커밋을 이력에서 제거하고 변경을 스테이징합니다.'])
    assert.deepEqual(r.push,['push','','abcdef1',true,'선택한 커밋과 이전 이력을 원격 저장소에 전송합니다.'])
  })
  await t.test('체리픽 실패 후 기존 선택을 유지하고 우클릭한 커밋에 포커스 복귀',()=>{
    assert.deepEqual(r.failure.selection,['first'])
    assert.deepEqual(r.focus,[true,'abcdef1'])
  })
  await t.test('재조회 중 검색창으로 옮긴 포커스 유지',()=>assert.deepEqual(r.searchFocus,[true,'query']))
  const latest=['patch-abcdef1',true]
  await t.test('A 응답 후 B 응답까지 이전 패치와 저장 버튼을 노출하지 않음',()=>{
    assert.deepEqual(r.races[0],[[null,false],latest])
  })
  await t.test('B 응답을 뒤늦은 A 응답으로 덮어쓰지 않음',()=>{
    assert.deepEqual(r.races[1],[latest,latest])
  })
  await t.test('패치 요청 후 선택 변경 시 응답 무효화',()=>{
    assert.deepEqual(r.stale,[[null,false],['third'],'abcdef2 · third'])
  })
  await t.test('재설정 방식과 순서',()=>{
    assert.deepEqual(r.reset,['소프트 · 스테이징 유지','혼합 · 스테이징 해제'])
  })
  await t.test('브랜치 비교 및 병합 방향',()=>{
    assert.deepEqual(r.branch,[
      '체크아웃','topic에서 새 브랜치…','체크아웃 후 main 위로 리베이스','현재 브랜치와 비교',
      '작업 트리로 차이점 표시','main → topic 위로 리베이스','main에 topic 병합','새 워크트리…',
      '풀 · main → 원격 위로 리베이스','풀 · main에 원격 병합','로컬 브랜치 삭제…',
      '로그 보기 · topic','새 태그…','현재 브랜치에 스쿼시 병합 · 스테이징만'
    ])
    assert.deepEqual(r.translated.map(items=>items[6]),['Merge topic into main','将 topic 合并到 main','main에 topic 병합'])
  })
  await t.test('우클릭한 행과 브랜치만 임시 강조',()=>{
    assert.deepEqual(r.during,['first'])
    assert.deepEqual(r.highlight,[false,true,false])
    assert.equal(r.branchTarget,true)
  })
  await t.test('선택과 다른 우클릭 대상에 병합 및 체리픽 요청',()=>{
    assert.deepEqual([r.merge?.action,r.merge?.key,r.merge?.oid],['merge','refs/heads/topic','abcdef1'])
    assert.equal(r.confirmMerge,true)
    assert.equal(r.cancelApplied,false)
    assert.deepEqual(r.latest,[['prepare'],false,'최신 상태 · 로컬 브랜치 · topic'])
    assert.deepEqual([r.pick?.action,r.pick?.oid],['pick','abcdef1'])
    assert.match(r.error,/모의 실행 실패/)
  })
  await t.test('선택한 커밋이 필터에서 제외되면 다른 행에 선택을 넘기지 않음',()=>{
    assert.deepEqual(r.excluded,[[],true,'third'])
  })
  for(const [key,name] of Object.entries({escape:'Esc',cancel:'확인 취소',failure:'실행 실패',refresh:'새로고침',filter:'커밋 필터',branchFilter:'브랜치 필터'})){
    await t.test(name+' 후 기존 선택 복원과 메뉴 정리',()=>{
      assert.deepEqual(r[key],{selection:['first'],target:false,hidden:true})
    })
  }
})
