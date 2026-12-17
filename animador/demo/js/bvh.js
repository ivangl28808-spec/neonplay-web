import*as c from"three";const r=l=>l.toFixed(4),x=l=>l.toFixed(3);export function crearBVH({huesos:l,pose:N,reposo:E,fotogramas:y,fps:Q,escala:$=100}){const a=l.filter(t=>t.obj.isBone||t.obj.isObject3D),F=new Map(a.map(t=>[t.obj,t])),g=t=>{let n=t.obj.parent;for(;n&&!F.has(n);)n=n.parent;return n?F.get(n):null},d=new Map(a.map(t=>[t,[]])),M=[];for(const t of a){const n=g(t);n?d.get(n).push(t):M.push(t)}const b=t=>1+d.get(t).reduce((n,o)=>n+b(o),0),p=M.sort((t,n)=>b(n)-b(t))[0];if(!p)throw new Error("El modelo no tiene esqueleto");E();const O=t=>t.obj.getWorldPosition(new c.Vector3),f=new Map(a.map(t=>[t,O(t)])),R=new Map(a.map(t=>[t,t.obj.getWorldQuaternion(new c.Quaternion)])),S=new Map,T=new Set;for(const t of a){let n=(t.nombre||t.obj.name||"hueso").replace(/^mixamorig\d*[:_]/,"").replace(/[^\w]/g,"_")||"hueso",o=n,e=2;for(;T.has(o);)o=n+"_"+e++;T.add(o),S.set(t,o)}const m=[];let s=`HIERARCHY
`;const H=(t,n)=>{const o="	".repeat(n),e=g(t),i=e?f.get(t).clone().sub(f.get(e)).multiplyScalar($):new c.Vector3;s+=`${o}${t===p?"ROOT":"JOINT"} ${S.get(t)}
${o}{
${o}	OFFSET ${r(i.x)} ${r(i.y)} ${r(i.z)}
`,s+=t===p?`${o}	CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
`:`${o}	CHANNELS 3 Zrotation Xrotation Yrotation
`,m.push(t);const I=d.get(t);if(I.length)for(const u of I)H(u,n+1);else{const u=e?f.get(t).clone().sub(f.get(e)).multiplyScalar($*.5):new c.Vector3(0,5,0);s+=`${o}	End Site
${o}	{
${o}		OFFSET ${r(u.x)} ${r(u.y)} ${r(u.z)}
${o}	}
`}s+=`${o}}
`};H(p,0),s+=`MOTION
Frames: ${y}
Frame Time: ${(1/Q).toFixed(6)}
`;const w=new c.Euler,h=new c.Quaternion,j=new Map;for(let t=0;t<y;t++){N(t);for(const o of m)j.set(o,o.obj.getWorldQuaternion(new c.Quaternion).multiply(R.get(o).clone().invert()));const n=[];for(const o of m){const e=g(o);if(h.copy(j.get(o)),e&&h.premultiply(j.get(e).clone().invert()),w.setFromQuaternion(h,"ZXY"),o===p){const i=O(o).multiplyScalar($);n.push(r(i.x),r(i.y),r(i.z))}n.push(x(w.z*180/Math.PI),x(w.x*180/Math.PI),x(w.y*180/Math.PI))}s+=n.join(" ")+`
`}return E(),{texto:s,huesos:m.length}}
