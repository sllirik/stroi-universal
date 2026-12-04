import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'

test('логин, предпросмотр, атомарное сохранение, конкуренция и перезапуск', {timeout: 20000}, async () => {
  const dir=await mkdtemp(join(tmpdir(),'stroi-admin-test-'))
  const reserve=createServer().listen(0,'127.0.0.1')
  await once(reserve,'listening')
  const port=reserve.address().port
  await new Promise(resolve=>reserve.close(resolve))
  const origin='http://127.0.0.1:'+port, password='local-admin-test-only'
  let child
  async function start() {
    child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{
      env:{...process.env,ADMIN_PORT:String(port),ADMIN_DATA_DIR:dir,ADMIN_PASSWORD:password},stdio:['ignore','pipe','inherit'],
    })
    await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw new Error('server exit '+code)})])
  }
  async function stop() {
    if (!child || child.exitCode!==null || child.signalCode!==null) return
    const exited=once(child,'exit');child.kill();await exited
  }
  const get=(cookie)=>fetch(origin+'/api/catalog',{headers:cookie?{cookie}:{}})
  const post=(path,input,cookie,source=origin)=>fetch(origin+'/api/'+path,{
    method:'POST',headers:{origin:source,'content-type':'application/json','x-catalog-admin':'1',...(cookie?{cookie}:{})},body:JSON.stringify(input),
  })
  async function login() {
    const res=await post('login',{password})
    assert.equal(res.status,200)
    const cookie=res.headers.get('set-cookie')
    assert.match(cookie,/HttpOnly; SameSite=Strict/)
    return cookie.split(';')[0]
  }
  try {
    await start()
    assert.equal((await get()).status,401)
    assert.equal((await post('login',{password:'invalid-pass'})).status,401)
    assert.equal((await post('login',{password},null,'http://other.test')).status,403)
    let cookie=await login()
    let catalog=await (await get(cookie)).json()
    assert.equal(catalog.items.length,95)
    assert.equal(catalog.items.find(i=>i.id==='vk-001').price,null)
    const rules=[
      {id:'vk-008',mode:'rub',value:200},
      {id:'vk-009',mode:'discount',value:1000,until:null},
      {id:'vk-010',mode:'discount',value:500,until:null},
      {id:'vk-011',mode:'discount',value:300,until:null},
    ]
    const request={revision:catalog.revision,rules}
    const view=await (await post('preview',request,cookie)).json()
    assert.deepEqual(view.rows.map(r=>r.after),[240200,328500,120650,187210])
    assert.equal((await post('preview',{...request,rules:[...rules,{id:'vk-001',mode:'rub',value:300}]},cookie)).status,400)
    assert.equal((await (await get(cookie)).json()).items.find(i=>i.id==='vk-008').effective,240000)
    const concurrent=await login()
    const other=await (await post('preview',request,concurrent)).json()
    assert.equal((await post('save',{id:view.id},cookie)).status,200)
    assert.equal((await post('save',{id:other.id},concurrent)).status,409)
    assert.equal((await post('save',{id:view.id},cookie)).status,409)
    await stop()
    await start()
    assert.equal((await get(cookie)).status,401)
    cookie=await login()
    catalog=await (await get(cookie)).json()
    assert.equal(catalog.items.find(i=>i.id==='vk-008').price,240200)
    assert.equal(catalog.items.find(i=>i.id==='vk-009').effective,328500)
    assert.equal(catalog.items.find(i=>i.id==='vk-001').price,null)
    assert.equal((await post('logout',{},cookie)).status,200)
    assert.equal((await get(cookie)).status,401)
  } finally { await stop();await rm(dir,{recursive:true,force:true}) }
})
