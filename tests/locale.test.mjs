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
  for(const path of ['views/panel.js','worker.mjs','utils/git.mjs']){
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
