'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {mount}=require('./runtime.cjs');
const driveSecret=defineSecret('EDT_R7_INSPECTION_HMAC');
const {crearBackendEdt}=require('./server/backend-edt.cjs');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore,FieldValue,Timestamp}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');
const {getAppCheck}=require('firebase-admin/app-check');
const getBackend=crearBackendEdt({iniciar:initializeApp,getFirestore,getAuth,getAppCheck,serverTimestamp:()=>FieldValue.serverTimestamp(),toTimestamp:ms=>Timestamp.fromMillis(ms)});
async function getDrive({projectId}){
 // A real approved per-file provider must be installed separately. No credential fallback.
 let name;try{name=require.resolve('./drive-provider.cjs')}catch(e){if(e.code==='MODULE_NOT_FOUND')return null;throw e;}
 const provider=require(name);
 if(typeof provider.tokenForDrive!=='function')return null;
 let key;
 if(typeof provider.readSigningKey==='function')key=await provider.readSigningKey({projectId});
 else {
  const encoded=driveSecret.value();
  if(typeof encoded==='string'&&/^[A-Za-z0-9_-]{43,171}$/.test(encoded))key=Buffer.from(encoded,'base64url');
 }
 return {tokenForDrive:binding=>provider.tokenForDrive(binding,{projectId}),key};
}
module.exports=mount({onRequest,getBackend,getDrive,driveSecret});
