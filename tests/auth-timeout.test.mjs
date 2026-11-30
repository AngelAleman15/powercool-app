import test from 'node:test'
import assert from 'node:assert/strict'
import { observeAuthSession, signOutLocally } from '../lib/authSessionObserver.ts'
const tick=ms=>new Promise(resolve=>setTimeout(resolve,ms))
test('Bootstrap, profile and logout have bounded waits without accepting late privileges', async()=>{
 let callback; let resolveProfile; const states=[]
 const client={auth:{onAuthStateChange(cb){callback=cb;return{data:{subscription:{unsubscribe(){}}}}},getSession(){return new Promise(()=>{})},async getUser(){return{data:{user:{id:'a'}}}},signOut(){return new Promise(()=>{})}}}
 const stop=observeAuthSession(client,()=>new Promise(resolve=>{resolveProfile=resolve}),state=>states.push(state),20)
 await tick(35);assert.equal(states.at(-1).loading,false);assert.ok(states.at(-1).error)
 callback('SIGNED_IN',{user:{id:'a'}});await tick(35);assert.ok(states.at(-1).error)
 resolveProfile({profile:{role:'admin'},permissions:{admin:true}});await tick(5);assert.equal(states.at(-1).profile,null)
 assert.ok((await signOutLocally(client,10)).error);stop()
})
