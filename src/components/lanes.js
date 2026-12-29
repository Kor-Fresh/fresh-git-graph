const colors=['#9380ff','#5ecc85','#e6bc54','#55c7da','#f882a8','#86aafa']
// 열린 부모마다 하나의 레인을 유지한다. 종료된 열은 즉시 회수하고 색상은 부모를 따라간다.
export function layout(rows){
  const ids=new Set(rows.map(row=>row.oid))
  const lanes=[]
  let next=0
  function lane(oid){
    const used=new Set(lanes.map(item=>item.color))
    let color
    for(let i=0;i<colors.length;i++){
      color=colors[next++%colors.length]
      if(!used.has(color)) break
    }
    return {oid,color,segments:[]}
  }
  return rows.map(({oid,parents})=>{
    let col=lanes.findIndex(l=>l.oid===oid)
    const incoming=col>=0
    if(!incoming){
      col=lanes.length
      lanes.push(lane(oid))
    }
    const before=lanes.slice(), node=before[col]
    const edges=[]
    lanes.splice(col,1)
    const links=[]
    const outgoing=[]
    let insert=col
    for(const parent of parents){
      if(!ids.has(parent)) continue
      let target=lanes.find(l=>l.oid===parent)
      if(!target){
        target=parent===parents[0]?{oid:parent,color:node.color,segments:[]}:lane(parent)
        lanes.splice(insert++,0,target)
      }
      // 자식 하나와 부모 하나가 이어질 때만 기존 구간을 연장한다.
      const segment=node.segments.length===1 && parents.length===1
        ? node.segments[0] : oid+'>'+parent
      outgoing.push(segment)
      target.segments=[...target.segments,segment]
      links.push({target,segment})
    }
    before.forEach((item,i)=>{
      if(i!==col) edges.push({from:i,to:lanes.indexOf(item),color:item.color,segments:item.segments})
    })
    for(const {target,segment} of links) edges.push({from:col,to:lanes.indexOf(target),color:target.color,segments:[segment]})
    return {col,color:node.color,incoming,edges,inbound:node.segments,outgoing,width:Math.max(before.length,lanes.length)}
  })
}

export function draw(rows) {
  const groups=new Map()
  function bind(item,hit,segments){
    if(!segments.length)return
    for(const id of segments){
      if(!groups.has(id))groups.set(id,new Set())
      groups.get(id).add(item)
    }
    const group=groups.get(segments[0])
    hit.onpointerenter=()=>group.forEach(piece=>piece.classList.add('lit'))
    hit.onpointerleave=()=>group.forEach(piece=>piece.classList.remove('lit'))
  }
  return layout(rows).map(({col,color,incoming,edges,width,inbound,outgoing})=>{
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    const x=i=>8+15*i
    function shape(tag,attrs){
      const item=document.createElementNS(svg.namespaceURI,tag)
      for(const [key,value] of Object.entries(attrs)) item.setAttribute(key,value)
      svg.append(item)
      return item
    }
    function line(d,stroke,segments){
      const path=shape('path',{d,stroke,fill:'none'})
      const hit=shape('path',{d,stroke:'transparent',fill:'none','stroke-width':8})
      bind(path,hit,segments)
    }
    if(incoming) line('M'+x(col)+' 0 V14',color,inbound)
    for(const edge of edges){
      const {from,to}=edge
      const start=from===col?14:0
      line('M'+x(from)+' '+start+(from===to?' V28':' V14 L'+x(to)+' 28'),edge.color,edge.segments)
    }
    svg.dataset.span=String(x(width-1)+5)
    const dot=shape('circle',{cx:x(col),cy:14,r:4,fill:color})
    bind(dot,dot,incoming||outgoing.length?[...outgoing,...inbound]:[Symbol()])
    svg.setAttribute('height',28)
    svg.setAttribute('preserveAspectRatio','none')
    return svg
  })
}

// 보이는 행에만 공통 좌표계를 적용해 화면 밖의 깊은 분기가 메시지를 밀지 않게 한다.
export function fitLanes(graph){
  const rows=graph.children
  if(!rows.length||!rows[0].classList.contains('row'))return
  const height=rows[0].offsetHeight
  const first=Math.floor(graph.scrollTop/height)
  const end=Math.min(rows.length,Math.ceil((graph.scrollTop+graph.clientHeight)/height))
  let span=13
  for(let i=first;i<end;i++) span=Math.max(span,Number(rows[i].firstChild.dataset.span))
  const width=Math.min(span,Math.floor(graph.clientWidth*.28))
  graph.style.setProperty('--lanes',width+'px')
  const box='0 0 '+span+' 28'
  for(let i=first;i<end;i++){
    const svg=rows[i].firstChild
    if(svg.getAttribute('viewBox')!==box) svg.setAttribute('viewBox',box)
  }
}
