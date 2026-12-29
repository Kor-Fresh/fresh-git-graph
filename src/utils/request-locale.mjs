import {AsyncLocalStorage} from 'node:async_hooks'
import {translate} from './locale.mjs'

// 동시에 열린 패널의 언어가 서로 섞이지 않게 요청 단위로 관리한다.
export const requestLocale=new AsyncLocalStorage()
export const t=key=>translate(key,requestLocale.getStore()||'ko')
