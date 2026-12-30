const paths={
  more:'M4 10h.01M10 10h.01M16 10h.01',
  expand:'M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5',
  restore:'M8 3v5H3m14 0h-5V3m0 14v-5h5M3 12h5v5',
  split:'M2 3h16v14H2zM10 3v14',
  unified:'M2 3h16v14H2zM5 7h10M5 10h7M5 13h9',
  settings:'M8 2h4l.6 2.4 2 .9 2.3-.9 1.6 3-1.9 1.7v2l1.9 1.7-1.6 3-2.3-.9-2 .9L12 18H8l-.6-2.2-2-.9-2.3.9-1.6-3 1.9-1.7v-2L1.5 7.4l1.6-3 2.3.9 2-.9z M7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  cancel:'M5 5l10 10M15 5 5 15',
  check:'M3 10l5 5L17 5',
  warning:'M10 2 1 18h18z M10 8v4m0 3v.1',
  info:'M2 10a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M10 9v5m0-8v.1',
  user:'M6 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M3 18q0-6 7-6t7 6',
  date:'M3 5h14v12H3z M3 9h14M7 3v4m6-4v4',
  refresh:'M17 8a7 7 0 1 0 0 5 M17 3v5h-5',
  branch:'M6 6v8m0-3c0-4 9 1 9-5 M4 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M13 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M4 16a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  copy:'M7 7h10v10H7z M4 13H3V3h10v1',
  agent:'M3 4h14v10H9l-5 3v-3H3z M7 9h6m-3-3v6',
  patch:'M4 2h8l4 4v12H4z M12 2v5h4 M7 11h6m-3-3v6',
  pick:'M2 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M10 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M6 9q1-7 7-7q-1 4 1 7',
  switch:'M3 5h12l-3-3m3 3-3 3 M17 15H5l3-3m-3 3 3 3',
  tree:'M2 5h6l2 2h8v10H2z M2 9h16',
  diff:'M3 3h14v14H3z M10 3v14 M5 10h3 M13.5 8v4 M12 10h3',
  compare:'M7 3 3 7l4 4M3 7h11 M13 9l4 4-4 4m4-4H6',
  reset:'M3 4v5h5 M3 9a7 7 0 1 1 2 6 M10 6v5l3 1',
  undo:'M7 4 2 9l5 5 M2 9h9q6 0 6 7',
  revert:'M7 4 3 8l4 4 M3 8h9a4 4 0 0 1 0 8H8',
  edit:'M3 17l1-5L14 2l4 4L8 16z M11 5l4 4',
  squash:'M3 4h4l3 4 3-4h4M10 8v9m-4-4 4 4 4-4',
  delete:'M3 5h14M8 5V2h4v3 M5 5l1 13h8l1-13 M8 9v5m4-5v5',
  rebase:'M5 17V3m-3 3 3-3 3 3 M15 16V9c0-3-3-3-6-3 M12 14l3 3 3-3',
  merge:'M5 3v12M15 3v4c0 5-10 2-10 8 M2 13l3 4 3-4',
  pull:'M10 2v11m-4-4 4 4 4-4 M3 13v4h14v-4',
  push:'M10 14V3L6 7m4-4 4 4 M3 13v4h14v-4',
  tag:'M2 3h8l8 8-7 7-9-9z M6 7h.1',
  add:'M10 3v14 M3 10h14',
  worktree:'M2 4h6v6H2z M12 10h6v6h-6z M5 10v3h7m3-5V4m-2 2h4',
  up:'M10 17V3m-6 6 6-6 6 6',
  down:'M10 3v14m-6-6 6 6 6-6',
  browser:'M10 4H3v13h13v-7 M9 11l8-8m-6 0h6v6',
  checks:'M2 10a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M6 10l3 3 5-6',
  commit:'M2 10h4m8 0h4M6 10a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  history:'M3 5h2m3 0h9M3 10h2m3 0h9M3 15h2m3 0h9',
  chevron:'M7 4l6 6-6 6'
}
const types=[
  [/^Copy revision|^复制版本/,'copy'],[/^Copy agent|^复制智能/,'agent'],[/^Create patch|^创建补丁/,'patch'],
  [/^New branch|^新建分支/,'add'],[/^New tag|^新建标签/,'tag'],[/^New worktree|^新建工作树/,'worktree'],
  [/^Show history|^查看历史/,'history'],[/^Pull|^Update project|^拉取|^更新项目/,'pull'],
  [/^Commit staged|^提交暂存/,'commit'],[/^Checkout|^检出/,'switch'],[/^Browse repository|^浏览此/,'tree'],
  [/Compare$|比较$/,'compare'],[/diff$|差异$/,'diff'],[/^Reset|^重置|^软重置|^混合重置/,'reset'],
  [/^Revert|^还原/,'revert'],[/^Undo|^撤销/,'undo'],[/^Edit|^编辑/,'edit'],[/Squash|压缩合并/,'squash'],
  [/^Delete|^Drop|^删除/,'delete'],[/rebase|变基/i,'rebase'],[/Merge$|合并$/,'merge'],[/^Push|^推送/,'push'],
  [/child commit|子提交/,'down'],[/parent commit|父提交/,'up'],[/browser|浏览器/,'browser'],[/PR · CI/,'checks'],
  [/^리비전 번호/,'copy'],[/^에이전트/,'agent'],[/^패치/,'patch'],[/^(Cherry|체리픽|拣选)/,'pick'],
  [/^새 브랜치/,'add'],[/^새 태그/,'tag'],[/^새 워크트리/,'worktree'],[/^로그 보기/,'history'],
  [/^프로젝트 업데이트|^풀 ·/,'pull'],[/^커밋 ·|^◎/,'commit'],[/^브랜치 ·|^추적된/,'branch'],
  [/체크아웃/,'switch'],[/저장소 탐색/,'tree'],[/비교$/,'compare'],[/차이$/,'diff'],
  [/재설정|^Soft|^Mixed/,'reset'],[/되돌리기/,'revert'],[/실행 취소/,'undo'],[/편집/,'edit'],
  [/스쿼시/,'squash'],[/삭제/,'delete'],[/리베이스/,'rebase'],[/병합/,'merge'],
  [/푸시/,'push'],[/하위 커밋/,'down'],[/상위 커밋/,'up'],[/브라우저/,'browser'],[/^PR/,'checks']
]
export function icon(type){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',paths[type])
  svg.setAttribute('viewBox','0 0 20 20')
  svg.setAttribute('aria-hidden','true')
  svg.append(path)
  return svg
}
export function decorate(button,children,type){
  const text=button.textContent
  const label=document.createElement('span')
  label.textContent=text
  const glyph=icon(type||types.find(([pattern])=>pattern.test(text))?.[1]||'branch')
  button.classList.add('menu-action')
  button.replaceChildren(glyph,label)
  if(children)button.append(icon('chevron'))
}
