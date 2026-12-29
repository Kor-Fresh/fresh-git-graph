// 각 묶음의 시작 번호를 다시 읽어 생략된 구간은 번호 계산에서 제외한다.
export function parseDiff(text){
  const rows=[]
  let old=0,next=0,inside=false
  const lines=text.split('\n')
  if(lines.at(-1)==='')lines.pop()
  for(const line of lines){
    const h=/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    let row={line,kind:'meta'}
    if(h){
      old=Number(h[1])
      next=Number(h[2])
      inside=true
      row.kind='hunk'
    }else if(line.startsWith('diff --git '))inside=false
    else if(inside){
      if(line[0]==='-')row={line,kind:'del',old:old++}
      if(line[0]==='+')row={line,kind:'add',next:next++}
      if(line[0]===' ')row={line,kind:'context',old:old++,next:next++}
      if(line[0]==='\\'&&rows.length){
        rows.at(-1).note=line
        continue
      }
    }
    rows.push(row)
  }
  return rows
}

export function pairDiff(rows){
  const pairs=[]
  for(let i=0;i<rows.length;){
    if(!['del','add'].includes(rows[i].kind)){
      pairs.push([rows[i],rows[i++]])
      continue
    }
    const left=[],right=[]
    while(rows[i]?.kind==='del')left.push(rows[i++])
    while(rows[i]?.kind==='add')right.push(rows[i++])
    for(let j=0;j<Math.max(left.length,right.length);j++)pairs.push([left[j],right[j]])
  }
  return pairs
}
