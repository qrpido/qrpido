import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {vault61} from '../../functions-edt/server/drive61-vault.mjs'

const nueva=()=>vault61(
 randomBytes(32).toString('hex')
)

const v=nueva()
const t='dato-de-prueba'
const box=v.sellar('A','drive1',t)

test('GK61 C2 guarda y recupera',()=>{
 assert.equal(v.abrir('A','drive1',box),t)
 assert.notEqual(v.sellar('A','drive1',t),box)
})

test('GK61 C2 usuario ajeno',()=>{
 assert.throws(
  ()=>v.abrir('B','drive1',box),
  /BOVEDA_INVALIDA/
 )
})

test('GK61 C2 cuenta Drive distinta',()=>{
 assert.throws(
  ()=>v.abrir('A','drive2',box),
  /BOVEDA_INVALIDA/
 )
})

test('GK61 C2 alteración y rotación',()=>{
 const x=Buffer.from(box,'base64url')
 x[12]^=1

 assert.throws(
  ()=>v.abrir('A','drive1',x.toString('base64url'))
 )

 assert.throws(
  ()=>nueva().abrir('A','drive1',box)
 )
})

test('GK61 C2 rechaza datos incompletos',()=>{
 assert.throws(()=>vault61(''))
 assert.throws(()=>v.sellar('','drive1',t))
 assert.throws(()=>v.sellar('A','drive1',''))
})
