import { test,expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const cfg=JSON.parse(readFileSync(new URL('../../../.staging/config.json',import.meta.url),'utf8'))
for(const role of ['admin','owner','tecnico','visor'])test('Real local Auth and permitted route for '+role,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto('/auth')
 await page.getByLabel('Correo electrónico').fill(cfg.users[role].email)
 await page.getByLabel('Código de acceso',{exact:true}).fill(cfg.users[role].password)
 await page.getByRole('button',{name:/Entrar|Ingresar|Iniciar sesión/}).click()
 await expect(page).toHaveURL('http://127.0.0.1:43188/')
 await page.goto('/equipos/20000000-0000-4000-8000-000000000001')
 await expect(page.getByText('Modelo prueba',{exact:false}).first()).toBeVisible()
 await page.reload()
 await expect(page.getByText('Modelo prueba',{exact:false}).first()).toBeVisible()
 if(role==='tecnico'||role==='visor'){
  await page.goto('/inventario');await expect(page).toHaveURL(/\/sin-acceso$/)
  await page.getByRole('button',{name:'Cambiar sesión'}).click()
 }else{
  await page.goto('/inventario');await expect(page.getByRole('heading',{name:/Inventario/}).first()).toBeVisible()
  await page.getByRole('button',{name:/Cerrar sesión|^Salir$/}).click()
 }
 await expect(page).toHaveURL(/\/auth$/)
 expect(errors).toEqual([])
})
