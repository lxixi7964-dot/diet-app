import{r as g,j as e,m as k}from"./motion-Cm-e6S7k.js";import{c as z,m as R,u as F,p as O,S as B,b as N,f as G,C as V,e as n}from"./index-V7Dn3eAg.js";import{u as D,a as d,V as E,B as W,b as h,c as q,d as I,e as Y}from"./three-Du3WOZ2o.js";import{C as Z}from"./CssStarfield-CQXM7LmW.js";import{R as L}from"./RevealText-z4WTOWnN.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const H=z("RotateCcw",[["path",{d:"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8",key:"1357e3"}],["path",{d:"M3 3v5h5",key:"1xhq8a"}]]);function A({position:x,count:o,seed:i,delay:l,period:r,scale:p=1}){const v=D(t=>t.viewport.dpr),s=g.useMemo(()=>({uTime:{value:0},uPixelRatio:{value:v},uPeriod:{value:r},uDelay:{value:l}}),[l,v,r]),{geometry:j,material:w}=g.useMemo(()=>{const t=R(i),u=new Float32Array(o*3),m=new Float32Array(o*3),f=new Float32Array(o*3),P=new Float32Array(o),S=[new d("#f3d18a"),new d("#e8c982"),new d("#fff0c5"),new d("#cf8057"),new d("#b04a57")];for(let a=0;a<o;a+=1){const _=t()*Math.PI*2,b=Math.acos(t()*2-1),y=new E(Math.sin(b)*Math.cos(_),Math.cos(b),Math.sin(b)*Math.sin(_));y.normalize(),u[a*3]=(t()-.5)*.06,u[a*3+1]=(t()-.5)*.06,u[a*3+2]=(t()-.5)*.06;const C=(.45+t()*1)*p;m[a*3]=y.x*C,m[a*3+1]=y.y*C*.86+.15,m[a*3+2]=y.z*C*.55;const M=S[Math.floor(t()*S.length)];f[a*3]=M.r,f[a*3+1]=M.g,f[a*3+2]=M.b,P[a]=.5+t()*1.25}const c=new W;c.setAttribute("position",new h(u,3)),c.setAttribute("aVelocity",new h(m,3)),c.setAttribute("aColor",new h(f,3)),c.setAttribute("aSize",new h(P,1));const T=new q({uniforms:s,transparent:!0,depthWrite:!1,blending:I,vertexShader:`
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uPeriod;
        uniform float uDelay;
        attribute vec3 aVelocity;
        attribute vec3 aColor;
        attribute float aSize;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float cycle = mod(uTime + uDelay, uPeriod) / uPeriod;
          float t = cycle;
          float easeOut = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 2.2);
          vec3 p = position + aVelocity * easeOut * 2.15;
          p.y -= t * t * 0.85;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(
            aSize * uPixelRatio * (54.0 / -mvPosition.z) * (1.0 - t * 0.6),
            0.8,
            9.0
          );
          vColor = aColor;
          vAlpha = smoothstep(0.0, 0.035, t) * (1.0 - smoothstep(0.32, 0.66, t));
        }
      `,fragmentShader:`
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float glow = pow(smoothstep(0.5, 0.0, d), 1.6);
          if (glow < 0.01) discard;
          gl_FragColor = vec4(vColor * 1.25, glow * vAlpha * 0.75);
        }
      `});return{geometry:c,material:T}},[o,p,i,s]);return g.useEffect(()=>()=>{j.dispose(),w.dispose()},[j,w]),Y(({clock:t})=>{s.uTime.value=t.elapsedTime}),e.jsx("points",{position:x,geometry:j,material:w,frustumCulled:!1})}function $({onReplay:x}){const o=F(),i=O[o],l=g.useRef(!1),r=Math.round(i.fireworks*.62),p=()=>{l.current||(l.current=!0,x())};return e.jsxs("div",{className:"scene ending-scene",children:[e.jsx("div",{className:"ending-backdrop","aria-hidden":"true"}),e.jsx(Z,{count:84,className:"ending-scene__stars",seed:96}),e.jsxs(B,{fallback:e.jsx(G,{variant:"ending"}),cameraPosition:[0,.2,9],cameraFov:46,children:[e.jsx(N,{count:i.endingStars,center:[0,.5,-4.5],spread:[13,9,6],color:"#b4c6ea",size:.55,opacity:.5,seed:102}),e.jsx(N,{count:Math.round(i.endingStars*.4),center:[0,.2,-3.2],spread:[8,5,3],color:"#e8c982",size:.7,opacity:.3,seed:103}),e.jsx(A,{position:[-2.35,1.35,-5.4],count:r,seed:131,delay:.3,period:6.4,scale:1.05}),e.jsx(A,{position:[2.5,.55,-6.2],count:Math.round(r*.8),seed:132,delay:2.7,period:8.2,scale:.9}),e.jsx(A,{position:[.35,1.9,-7.6],count:Math.round(r*.65),seed:133,delay:4.8,period:7.3,scale:.78})]}),e.jsx("div",{className:"ending-silhouette","aria-hidden":"true",children:e.jsxs("svg",{viewBox:"0 0 420 300",preserveAspectRatio:"xMidYMax meet",role:"presentation",children:[e.jsxs("defs",{children:[e.jsxs("linearGradient",{id:"endingTreeStroke",x1:"0",y1:"0",x2:"0",y2:"1",children:[e.jsx("stop",{offset:"0%",stopColor:"#e8c982",stopOpacity:".45"}),e.jsx("stop",{offset:"100%",stopColor:"#8a6c36",stopOpacity:".06"})]}),e.jsxs("radialGradient",{id:"endingTreeGlow",cx:"50%",cy:"45%",r:"50%",children:[e.jsx("stop",{offset:"0%",stopColor:"#e8c982",stopOpacity:".09"}),e.jsx("stop",{offset:"100%",stopColor:"#e8c982",stopOpacity:"0"})]})]}),e.jsx("ellipse",{cx:"210",cy:"168",rx:"188",ry:"150",fill:"url(#endingTreeGlow)"}),e.jsx("path",{d:"M210 28 L259 142 L245 142 L292 236 L272 236 L318 292 L102 292 L148 236 L128 236 L175 142 L161 142 Z",fill:"none",stroke:"url(#endingTreeStroke)",strokeWidth:"1.2"}),e.jsx("path",{d:"M210 56 l6.5 20 20-6.5 -13 17.5 13 17.5 -20-6.5 -6.5 21 -6.5-21 -20 6.5 13-17.5 -13-17.5 20 6.5z",fill:"#e8c982",fillOpacity:".35"}),Array.from({length:24},(v,s)=>e.jsx("circle",{cx:142+s*37%136,cy:190+s*23%82,r:s%5===0?1.8:1,fill:s%7===0?"#b8535a":"#e8c982",opacity:.16+s%4*.05},s))]})}),e.jsxs("div",{className:"ending-ui ui-layer",children:[e.jsx(V,{delay:.6,children:n.chapters.ending}),e.jsxs("div",{className:"ending-copy",children:[e.jsx(L,{text:n.ending.lineOne,className:"ending-copy__first",delay:.9,stagger:.05}),e.jsx(L,{text:n.ending.lineTwo,className:"ending-copy__second",delay:1.5,stagger:.048}),e.jsxs(k.div,{className:"ending-greeting",initial:{opacity:0,y:12,filter:"blur(8px)"},animate:{opacity:1,y:0,filter:"blur(0px)"},transition:{duration:1.3,delay:3,ease:[.22,1,.36,1]},children:[e.jsx("span",{children:n.ending.greeting}),e.jsx("span",{className:"ending-greeting__star","aria-hidden":"true",children:"✦"})]})]}),e.jsxs(k.div,{className:"ending-replay",initial:{opacity:0},animate:{opacity:1},transition:{duration:1.2,delay:4.1},children:[e.jsxs("button",{type:"button",className:"text-button text-button--quiet",onClick:p,children:[e.jsx(H,{size:14,strokeWidth:1.4,"aria-hidden":"true"}),e.jsx("span",{children:n.ending.replay})]}),e.jsx("span",{className:"ending-replay__note",children:n.ending.tinyNote})]})]})]})}export{$ as EndingScene};
