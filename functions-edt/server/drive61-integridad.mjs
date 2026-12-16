// GK61-C6C
export function entrada61(m,at){
 const n=m?.bridgeRev??0
 if(!Number.isSafeInteger(n)||n<0||
    n>=Number.MAX_SAFE_INTEGER)
  throw Error('REVISION_INVALIDA')
 return {
  bridgeRev:n+1,
  lastBridgeAt:at,
  dirty:true
 }
}

export function vigente61(initial,current){
 return (initial?.bridgeRev??0)===
        (current?.bridgeRev??0)
}
