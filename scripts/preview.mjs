import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const dir=mkdtempSync(join(tmpdir(),'fresh-ui-'))
const read=path=>readFileSync('src/'+path,'utf8')
const html=read('views/index.html').replace('<link rel="stylesheet" href="style.css">','<style>'+read('views/style.css')+'</style>')
const rows=['로그 필터 개선','브랜치 검색 추가','파일 비교 화면 수정','Merge feature/search','작성자 필터 구현','한글 경로 테스트','프로젝트 설정'].map((title,i)=>({
  oid:'abcde'+i,parents:([[1],[2],[3],[4,5],[6],[6],[]])[i].map(j=>'abcde'+j),title,author:'Demo',time:1798508110-i*2400
}))
const refs=['main','feature/search','origin/main'].map((name,i)=>({name,key:(i===2?'refs/remotes/':'refs/heads/')+name,kind:i===2?'remotes':'heads',oid:rows[[0,4,2][i]].oid}))
refs[0].upstream='origin/main'
const changes=[
  {path:'src/panel.js',status:'M',kind:'unstaged'},
  {path:'src/저장.js',status:'A',kind:'staged'},
  {path:'src/new.js',status:'?',kind:'untracked'}
]
const mock=`
let fixture=${JSON.stringify({id:'demo',stamp:'v1',graphStamp:'g1',rows,refs,head:rows[0].oid,current:'main',changes,dirty:true})}
const orca={locale:"ko-KR",storage:{async get(){return null},async set(){}},on(){},plugin:{async request(_,q){
  if(q.type==='load')return structuredClone(fixture)
  if(q.type==='poll'){
    const {rows,...snapshot}=fixture
    return {changed:q.stamp!==fixture.stamp,snapshot:structuredClone(snapshot)}
  }
  if(q.type==='changes'){
    if(q.stamp!==fixture.stamp||!fixture.changes.some(c=>c.path===q.path&&c.kind===q.kind))return {error:'잘못된 변경 요청'}
    return {diff:'@@ -1 +1 @@\\n-before\\n+'+q.path+' '+fixture.stamp}
  }
  return {data:q.file?'@@ -1 +1 @@\\n-before\\n+after':['src/panel.js']}
}}};`
const checks=`
function waitForDiff(path){
  return new Promise(resolve=>{
    const observer=new MutationObserver(check)
    function check(){
      if(!viewer.textContent.includes(path+' '+fixture.stamp))return
      observer.disconnect()
      resolve()
    }
    observer.observe(viewer,{childList:true,subtree:true,characterData:true})
    check()
  })
}
setTimeout(()=>{
  const sample=[
    {oid:'abcd',title:'alpha',author:'한',time:1700000000},
    {oid:'efgh',title:'beta',author:'둘',time:1710000000}
  ]
  if(filterRows(sample,'abc','','','').length!==1 || filterRows(sample,'beta','','','').length!==1)return
  if(filterRows(sample,'','한','','').length!==1 || filterRows(sample,'','','2024-01-01','').length!==1)return
  if(filterRows(sample,'ALPHA','한','2023-11-01','2023-11-30').length!==1)return
  if(filterRows(sample,'beta','한','2023-11-01','2023-11-30').length!==0)return
  for(const id of ['byBranch','byUser','byDate','byPath']){
    document.getElementById(id).click()
    if(popup.hidden || !popup.querySelector('input'))return
    close()
  }
  for(const lang of ['en','zh','ko']){
    preference=lang
    localize()
    render()
    if(graph.querySelector('.head-badge strong')?.textContent!=='main')return
    state.current=''
    render()
    if(graph.querySelector('.head-badge.detached')?.title!==t('분리된 HEAD'))return
    state.current='main'
  }
  render()
  const first=document.querySelector('.row')
  const dot=graph.children[1].querySelector('circle')
  dot.dispatchEvent(new Event('pointerenter'))
  if(graph.querySelectorAll('circle.lit').length!==4 || graph.querySelectorAll('path.lit').length<3)return
  dot.dispatchEvent(new Event('pointerleave'))
  if(graph.querySelector('.lit'))return
  const line=graph.children[4].querySelector('path[stroke="transparent"]')
  line.dispatchEvent(new Event('pointerenter'))
  if(!graph.children[4].querySelector('.lit')||first.querySelector('.lit'))return
  line.dispatchEvent(new Event('pointerleave'))
  if(graph.querySelector('.lit'))return
  first.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:innerWidth-1,clientY:innerHeight-1}))
  if(!popup.innerText.includes('체리픽'))return
  const disabled=popup.querySelector('button:disabled')
  if(!disabled||disabled.onclick||disabled.onpointerenter||disabled.tabIndex!==-1)return
  disabled.click()
  if(dialog.open||document.querySelector('.submenu'))return
  const branch=[...popup.querySelectorAll('button')].find(b=>b.textContent.includes('브랜치 · 태그'))
  branch.click()
  const tracking=document.querySelector('.submenu [aria-haspopup]')
  if(!tracking)return
  tracking.click()
  window.dispatchEvent(new Event('resize'))
  for(const menu of menus){
    const box=menu.getBoundingClientRect()
    if(box.bottom>innerHeight-9||box.top<9||box.left<9||box.right>innerWidth-9)return
    if(menu.scrollHeight>menu.clientHeight){
      menu.scrollTop=menu.scrollHeight
      if(menu.lastElementChild.getBoundingClientRect().bottom>box.bottom+1)return
    }
  }
  if([...document.querySelectorAll('.menu-action')].some(b=>b.querySelectorAll('svg').length!==(b.hasAttribute('aria-haspopup')?2:1)))return
  if(document.querySelectorAll('.submenu').length!==2 || document.querySelectorAll('.open').length!==2)return
  if([...document.querySelectorAll('.submenu')].some(menu=>menu.getBoundingClientRect().right>innerWidth))return
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
  if(document.querySelector('.submenu')||!popup.hidden)return
  first.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}))
  popup.querySelector('[aria-haspopup]').dispatchEvent(new Event('pointerenter'))
  setTimeout(async()=>{
  if(!document.querySelector('.submenu'))return
  close()
  first.focus()
  ask('브랜치 삭제 확인','target'.repeat(70),null,'','delete','details'.repeat(200))
  if(document.activeElement!==document.getElementById('cancel')||document.getElementById('ok').getBoundingClientRect().bottom>innerHeight)return
  dialog.requestClose()
  if(dialog.open||document.activeElement!==first)return
  document.querySelector('#branches').click()
  if(!popup.innerText.includes('프로젝트'))return
  close()
  first.click()
  for(let i=0;i<10;i++)await Promise.resolve()
  if(document.querySelector('.add .numbers span:last-child')?.textContent!=='1')return
  const controls=document.querySelectorAll('#diff-tools button')
  controls[0].click()
  controls[3].click()
  if(!document.querySelector('nav').hidden||document.querySelectorAll('.code-pane').length!==2)return
  controls[4].click()
  if(!document.querySelector('footer.expanded'))return
  controls[4].click()
  controls[0].click()
  controls[1].click()
  if(document.querySelector('footer.expanded')||document.querySelectorAll('.code-pane').length!==1)return
  document.body.dataset.step='변경 파일 목록'
  document.querySelector('#changes').click()
  const files=[...document.querySelectorAll('footer nav button')]
  if(footer.hidden||files.length!==3)return
  const target=fixture.changes.find(c=>files[1].textContent.includes(c.path.split('/').pop()))
  if(!target)return
  document.body.dataset.step='선택 파일 비교'
  files[1].click()
  await waitForDiff(target.path)
  document.body.dataset.step='저장 후 비교 갱신'
  fixture.stamp='v2'
  await syncRepository()
  await waitForDiff(target.path)
  if(graph.querySelector('.row')!==first)return
  document.body.dataset.step='변경 없음'
  const savedChanges=fixture.changes
  fixture={...fixture,changes:[],dirty:false,stamp:'clean'}
  await syncRepository()
  if(viewer.textContent!==t('변경 파일 없음')||document.querySelector('nav button'))return
  fixture={...fixture,changes:savedChanges,dirty:true,stamp:'edited'}
  await syncRepository()
  await waitForDiff(savedChanges[0].path)
  document.querySelectorAll('nav button')[1].click()
  await waitForDiff(target.path)
  document.body.dataset.step='외부 체크아웃'
  fixture={...fixture,stamp:'v3',graphStamp:'g2',current:'feature/search',head:fixture.refs[1].oid}
  await syncRepository()
  if(graph.querySelector('.head-badge strong')?.textContent!==fixture.current||
    !document.querySelector('#branches').textContent.includes(fixture.current))return
  document.body.dataset.passed='yes'
  graph.children[1].querySelector('circle').dispatchEvent(new Event('pointerenter'))
  },180)
},100)`
const page=join(dir,'preview.html')
writeFileSync(page,html.replace('<script type="module" src="panel.js"></script>',()=>'<script type="module">'+mock+read('utils/locale.mjs')+read('components/diff.js')+read('components/lanes.js')+read('components/icons.js')+read('views/panel.js').replace(/^import.*\n/gm,'')+checks+'</script>'))
try{
  mkdirSync(join(process.cwd(),'output'),{recursive:true})
  for(const width of [1040,375]){
    const result=execFileSync(process.argv[2]||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
      '--headless','--disable-background-networking','--no-first-run','--disable-extensions','--disable-sync',
      '--user-data-dir='+join(dir,'profile'),'--window-size='+width+',640','--virtual-time-budget=1500',
      '--dump-dom','--screenshot='+join(process.cwd(),'output','preview-'+width+'.png'),pathToFileURL(page).href
    ],{encoding:'utf8',windowsHide:true,timeout:20000})
    assert.ok(result.includes('data-passed="yes"'),width+'px 화면 동작 확인 실패 · '+(result.match(/data-step="([^"]+)"/)?.[1]||'기본 화면'))
    console.log(width+'px 화면 확인 완료')
  }
}finally{rmSync(dir,{recursive:true,force:true,maxRetries:4})}
