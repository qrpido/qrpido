import test from 'node:test'
import assert from 'node:assert/strict'
import {
 entrada61,vigente61
} from '../../functions-edt/server/drive61-integridad.mjs'

test('GK61 6C entrada sin recibo',()=>{
 const m=entrada61({},'t')
 assert.equal(m.dirty,true)
 assert.equal(m.lastSyncAt,undefined)
 assert.equal(m.bridgeRev,1)
})

test('GK61 6C conserva recibo',()=>{
 const a={lastSyncAt:'anterior',dirty:false}
 const b={...a,...entrada61(a,'t')}
 assert.equal(b.lastSyncAt,'anterior')
 assert.equal(b.lastBridgeAt,'t')
 assert.equal(b.dirty,true)
 assert.equal(vigente61(a,b),false)
})

test('GK61 6C entradas con igual fecha',()=>{
 const a=entrada61({},'t')
 const b=entrada61(a,'t')
 assert.equal(b.bridgeRev,2)
 assert.equal(vigente61(a,b),false)
 assert.equal(vigente61(b,{...b}),true)
 assert.equal(vigente61(undefined,{}),true)
})
