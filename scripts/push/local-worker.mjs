import { createServer } from 'node:http'
import { dispatchPush, workerAuthorized } from '../../.local-tools/pushServer.mjs'
const server=createServer(async(request,response)=>{
 if(request.url!=='/api/push/dispatch'||request.method!=='POST'){response.writeHead(404).end();return}
 if(!workerAuthorized(typeof request.headers.authorization==='string'?request.headers.authorization:null)){response.writeHead(401).end();return}
 try{const result=await dispatchPush();response.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result))}
 catch{console.error('local_push_worker_failed');response.writeHead(503).end()}
})
// This listener is confined to the development WSL VM; never expose it externally.
server.listen(43201,'0.0.0.0',()=>console.log('Local scheduled push worker ready'))
