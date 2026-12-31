import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {language,messages,translate} from '../src/utils/locale.mjs'
import {requestLocale,t} from '../src/utils/request-locale.mjs'

test('지역 코드와 수동 언어 선택, 자동 복귀 및 영어 기본값',()=>{
  for(const [tag,result] of [['ko-KR','ko'],['zh_Hans_CN','zh'],['ZH-cn','zh'],['en-US','en'],['es-MX','en'],[null,'en']]){
    assert.equal(language('auto',tag),result)
    for(const lang of ['ko','zh','en'])assert.equal(language(lang,tag),lang)
  }
})
test('패널과 워커의 번역 키가 세 언어에 모두 있다',()=>{
  for(const path of ['views/panel.js','worker.mjs','utils/git.mjs','utils/project.mjs']){
    const src=readFileSync(new URL('../src/'+path,import.meta.url),'utf8')
    for(const [,key] of src.matchAll(/\bt\('([^']+)'\)/g))assert.ok(Object.hasOwn(messages,key.replaceAll('\\n','\n')),key)
  }
  for(const [key,pair] of Object.entries(messages)){
    assert.equal(pair.length,2)
    assert.equal(translate(key,'ko'),key)
    for(const label of pair)assert.ok(label.trim()&&!/[가-힣]/.test(label),key)
  }
})
test('동시 워커 요청의 언어 격리',async()=>{
  const result=await Promise.all(['zh','en','ko'].map(lang=>requestLocale.run(lang,async()=>{
    await Promise.resolve()
    return t('취소')
  })))
  assert.deepEqual(result,['取消','Cancel','취소'])
})

test('Git 메뉴의 한국어 원문과 영어·중국어 번역',()=>{
  for(const [key,en,zh] of [
    ['현재 브랜치와 비교','Compare with Current','与当前分支比较'],
    ['작업 트리로 차이점 표시','Show Diff with Working Tree','显示与工作区的差异'],
    ['현재 브랜치에 병합','Merge into Current','合并到当前分支'],
    ['현재 브랜치에 스쿼시 병합 · 스테이징만','Squash Merge into Current · Stage only','压缩合并到当前分支 · 仅暂存'],
    ['HEAD 버전과 비교','Compare with HEAD','与 HEAD 版本比较'],
    ['로컬과 비교','Compare with Local','与本地比较'],
    ['현재 브랜치를 여기로 재설정…','Reset Current Branch to Here…','将当前分支重置到此处…'],
    ['소프트 · 스테이징 유지','Soft · Keep staged','软重置 · 保留暂存'],
    ['혼합 · 스테이징 해제','Mixed · Unstage','混合重置 · 取消暂存'],
    ['커밋 되돌리기','Revert Commit','还原提交'],
    ['Cherry-Pick','Cherry-Pick','拣选'],
    ['커밋 실행 취소…','Undo Commit…','撤销提交…'],
    ['여기까지의 내용을 모두 푸시…','Push All up to Here…','推送到此处的所有提交…'],
    ['체크아웃','Checkout','检出'],
    ['분리된 HEAD로 체크아웃 → ','Checkout detached HEAD → ','检出分离的 HEAD → '],
    ['{0}에서 새 브랜치…','New Branch from {0}…','从 {0} 新建分支…'],
    ['커밋 삭제','Drop commit','删除提交']
  ]){
    assert.equal(translate(key,'ko'),key)
    assert.equal(translate(key,'en'),en,key)
    assert.equal(translate(key,'zh'),zh,key)
  }
})
