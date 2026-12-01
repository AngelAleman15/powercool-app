import test from 'node:test'
import assert from 'node:assert/strict'
import {validPushEndpoint,pushFailure,privateNotification} from '../lib/pushPolicy.ts'
test('Web Push restricts network destinations and classifies retries without leaking error contents',()=>{
 for(const value of ['https://fcm.googleapis.com/fcm/send/test','https://updates.push.services.mozilla.com/wpush/v2/test','https://web.push.apple.com/test','https://wns2-x.notify.windows.com/w/?token=x'])assert.equal(validPushEndpoint(value),true)
 for(const value of ['http://127.0.0.1/private','https://fcm.googleapis.com.evil.invalid/x','https://x@fcm.googleapis.com/x','https://fcm.googleapis.com:444/x','https://[::1]/x','https://fcm.googleapis.com/x#fragment'])assert.equal(validPushEndpoint(value),false)
 assert.equal(pushFailure({statusCode:410,body:'secret'},1).result,'expired')
 assert.equal(pushFailure({statusCode:403},1).result,'failed')
 assert.equal(pushFailure({statusCode:429,headers:{'retry-after':'900'}},1).retry,900)
 assert.equal(pushFailure({statusCode:503},4).result,'retry')
 assert.equal(pushFailure(new Error('confidential endpoint'),1).code,'provider_temporary_failure')
 assert.deepEqual(Object.keys(privateNotification('id','token')).sort(),['body','id','receiptToken','title','url','version'])
})
