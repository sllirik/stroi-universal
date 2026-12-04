import test from 'node:test'
import assert from 'node:assert/strict'
import { change, effective } from './pricing.mjs'
const item = { price: 240000, discount: 0, until: null }
test('рубли и проценты применяются к базовой цене в копейках', () => {
  assert.equal(change(item,{mode:'rub',value:200}).price,240200)
  assert.equal(change(item,{mode:'rub',value:-300}).price,239700)
  assert.equal(change(item,{mode:'percent',value:700}).price,256800)
  assert.equal(change({ ...item, price: 101 },{mode:'percent',value:5000}).price,152)
})
test('разные скидки независимы, новая скидка заменяет старую, срок возвращает базу', () => {
  const now=1000
  for (const [value,result] of [[1000,216000],[500,228000],[300,232800]]) {
    const next=change({...item,discount:200},{mode:'discount',value,until:now+1},now)
    assert.equal(next.price,item.price)
    assert.equal(effective(next,now),result)
    assert.equal(effective(next,now+1),item.price)
  }
})
test('неизвестная цена, невозможные цены и накопление наценки на базу', () => {
  assert.equal(change(item,{mode:'unknown'}).price,null)
  assert.equal(change({...item,price:null},{mode:'set',value:1250}).price,1250)
  assert.throws(()=>change({...item,price:null},{mode:'rub',value:200}))
  assert.throws(()=>change(item,{mode:'rub',value:-240000}))
  assert.throws(()=>change(item,{mode:'discount',value:10000,until:null}))
  const next=change({...item,discount:1000},{mode:'rub',value:200})
  assert.equal(effective(next),216180)
})
