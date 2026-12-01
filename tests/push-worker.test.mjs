import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8')
test('Push worker uses fixed private text, deduplicates display and acknowledges real handling separately',async()=>{
 const listeners={},records=new Map(),shown=[],ack=[],opened=[]
 const cache={match:async key=>records.get(String(key)),put:async(key,value)=>{records.set(String(key),value)},keys:async()=>[...records.keys()],delete:async key=>records.delete(String(key))}
 const self={location:{origin:'https://powercool.test'},addEventListener:(event,cb)=>{listeners[event]=cb},skipWaiting(){},clients:{claim(){},matchAll:async()=>[],openWindow:async url=>{opened.push(url)}},registration:{showNotification:async(title,options)=>{shown.push({title,...options})}}}
 runInNewContext(source,{self,URL,Response,caches:{open:async()=>cache},fetch:async(url,options)=>{ack.push(JSON.parse(options.body));return new Response(null,{status:204})}})
 const payload={version:1,id:'00000000-0000-4000-8000-000000000001',receiptToken:'00000000-0000-4000-8000-000000000002',title:'PRIVATE CUSTOMER',body:'PRIVATE CUSTOMER',url:'https://evil.invalid'}
 for(let i=0;i<2;i++){let done;listeners.push({data:{json:()=>payload},waitUntil:p=>{done=p}});await done}
 assert.equal(shown.length,1);assert.equal(shown[0].title,'PowerCool');assert.equal(JSON.stringify(shown).includes('PRIVATE CUSTOMER'),false);assert.equal(ack.length,2);assert.equal(ack[0].displayed,true)
 let clicked;listeners.notificationclick({notification:{data:{url:'https://evil.invalid'},close(){}},waitUntil:p=>{clicked=p}});await clicked;assert.deepEqual(opened,['/'])
})
