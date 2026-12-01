import {chromium} from '@playwright/test'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {config} from '../staging/runtime.mjs'
const cfg=await config(),secrets=JSON.parse(await readFile('.staging/push-secrets.json','utf8')),origin='http://127.0.0.1:43200'
const evidence={platform:'Windows installed Chrome',tabClosed:false,providerAccepted:false,received:false,displayed:false,syntheticPush:false}
const context=await chromium.launchPersistentContext('.staging/push-chrome-profile',{channel:'chrome',headless:false,ignoreDefaultArgs:['--disable-background-networking'],args:['--no-first-run','--no-default-browser-check']})
try {
 await context.grantPermissions(['notifications'],{origin})
 await context.addInitScript(()=>{const original=PushManager.prototype.subscribe;PushManager.prototype.subscribe=async function(...args){try{return await original.apply(this,args)}catch(error){window.__pushFailure={name:error.name,message:error.message};throw error}}})
 const page=await context.newPage();await page.goto(origin+'/auth')
 await page.evaluate(()=>localStorage.clear());await page.reload()
 await page.getByLabel('Correo electrónico').fill(cfg.users.admin.email);await page.getByLabel('Código de acceso',{exact:true}).fill(cfg.users.admin.password);await page.getByRole('button',{name:'Ingresar'}).click();await page.waitForURL(origin+'/')
 await page.goto(origin+'/configuracion')
 if (await page.getByRole('button',{name:/Notificaciones/}).first().isVisible().catch(()=>false)) await page.getByRole('button',{name:/Notificaciones/}).first().click()
 const button=page.getByRole('button',{name:'Activar notificaciones push',exact:true})
 await button.waitFor();await button.click({timeout:15000})
 try{await page.getByText('Notificaciones push activadas en este dispositivo.',{exact:true}).waitFor({timeout:60000})}catch{
  evidence.subscriptionFailure=await page.evaluate(()=>window.__pushFailure||null)
  evidence.pageAlerts=await page.locator('[role=alert]').allTextContents()
  throw new Error('Browser subscription did not complete')
 }
 const session=await page.evaluate(()=>{for(const key of Object.keys(localStorage)){if(key.endsWith('-auth-token')){const value=JSON.parse(localStorage.getItem(key));if(value.access_token)return value}}})
 if(!session?.access_token)throw new Error('Browser session missing')
 const rpc=async(name,body)=>{const response=await fetch(cfg.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:cfg.anonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body||{})});if(!response.ok)throw new Error('Local RPC failed: '+name+' '+response.status);return response.json()}
 const devices=await rpc('obtener_dispositivos_push');const device=devices.find(d=>d.current_session&&!d.revoked_at);if(!device)throw new Error('Subscription not confirmed by server')
 const id=await rpc('solicitar_prueba_push',{p_subscription_id:device.id})
 await context.newPage() // Keep Chrome running, with no PowerCool window or tab.
 for(const tab of context.pages())if(tab.url().startsWith(origin))await tab.close()
 evidence.tabClosed=context.pages().every(p=>!p.url().startsWith(origin));if(!evidence.tabClosed)throw new Error('PowerCool tab is still open')
 const response=await fetch(origin+'/api/push/dispatch',{method:'POST',headers:{Authorization:'Bearer '+secrets.workerSecret}})
 evidence.dispatchHTTP=response.status;if(!response.ok)throw new Error('Local dispatcher failed')
 evidence.dispatch=await response.json()
 for(let n=0;n<45;n++){
  const state=await rpc('obtener_envio_push',{p_id:id});evidence.state=state.estado;evidence.providerAccepted=!!state.aceptado_por_servicio;evidence.received=!!state.recibido_en_dispositivo;evidence.displayed=!!state.mostrado_por_navegador
  if(evidence.received)break
  await new Promise(resolve=>setTimeout(resolve,1000))
 }
 evidence.closedDuringReceipt=context.pages().every(p=>!p.url().startsWith(origin))
 if(!evidence.received)throw new Error('Provider acceptance did not become confirmed device receipt')
 const reopened=await context.newPage();await reopened.goto(origin+'/configuracion');
 await reopened.getByRole('region',{name:'Dispositivos con notificaciones'}).getByRole('button',{name:'Revocar dispositivo'}).first().click();
 await reopened.getByText('No tienes dispositivos activos registrados.',{exact:true}).waitFor();
 evidence.deviceRevocation=(await rpc('obtener_dispositivos_push')).filter(d=>!d.revoked_at).length===0;
 if(!evidence.deviceRevocation)throw new Error('Own device revocation was not confirmed');
 evidence.result=evidence.displayed?'received_and_displayed':'received_without_display'
 console.log(JSON.stringify(evidence))
} catch(error){evidence.result='blocked';evidence.error=error.message;console.log(JSON.stringify(evidence));process.exitCode=1}
finally{await mkdir('docs/engineering/evidence',{recursive:true});await writeFile('docs/engineering/evidence/push-closed-tab.json',JSON.stringify(evidence,null,2)+'\n');await context.close()}
