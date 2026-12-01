import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const source = await readFile(new URL('../public/sw.js',import.meta.url),'utf8')
function worker() {
  const listeners = {}; const writes = []; const deletions = []
  const scope = {
    self: { addEventListener: (name,cb) => { listeners[name]=cb }, location: { origin: 'https://powercool.test' }, skipWaiting() {}, clients: { claim() {} } },
    caches: { keys: async()=>['powercool-v4','powercool-static-v5','powercool-static-v6','powercool-push-receipts-v1','other-app'], delete: async name=>{ deletions.push(name) }, open: async()=>({ put: async request=>{ writes.push(request.url) } }), match: async()=>null },
    URL, Response, fetch: async()=>new Response('static resource'),
  }
  runInNewContext(source,scope)
  return { listeners, writes, deletions }
}
test('Service worker never intercepts documents, RSC, Auth or external requests', () => {
  const {listeners} = worker()
  for(const path of ['/','/equipos','/equipos?_rsc=abc','/auth','/api/data','https://example.com/data']) {
    let intercepted=false
    listeners.fetch({ request:{ method:'GET',url:path.startsWith('http')?path:'https://powercool.test'+path }, respondWith(){ intercepted=true } })
    assert.equal(intercepted,false,path)
  }
})
test('Static resources are cached and only PowerCool legacy caches are removed', async () => {
  const {listeners,writes,deletions} = worker();let response;const work=[]
  listeners.fetch({request:{method:'GET',url:'https://powercool.test/_next/static/test.js'},respondWith(p){response=p},waitUntil(p){work.push(p)}})
  await response;await Promise.all(work)
  assert.equal(writes.length,1)
  let activation
  listeners.activate({waitUntil(p){activation=p}});await activation
  assert.deepEqual(deletions,['powercool-v4','powercool-static-v5'])
})
