import{r as l,j as e,m as C}from"./motion-Cm-e6S7k.js";import{m as z,u as R,e as v,S as F,b as M,p as N,f as D,C as k}from"./index-V7Dn3eAg.js";import{u as _,a as h,V as B,B as E,b as n,c as L,d as V,e as G}from"./three-Du3WOZ2o.js";import{C as O}from"./CssStarfield-CQXM7LmW.js";import{R as W}from"./RevealText-z4WTOWnN.js";import{A as X}from"./arrow-right-C4feMOuv.js";function I({count:r,seed:d=99}){const c=_(t=>t.viewport.dpr),i=l.useMemo(()=>({uTime:{value:0},uPixelRatio:{value:c}}),[c]),{geometry:s,material:u}=l.useMemo(()=>{const t=z(d),m=new Float32Array(r*3),p=new Float32Array(r*3),f=new Float32Array(r*3),x=new Float32Array(r),b=new Float32Array(r),g=new Float32Array(r),A=[new h("#ffe9b4"),new h("#e8c982"),new h("#fff7e7"),new h("#d6a34b")];for(let a=0;a<r;a+=1){m[a*3]=(t()-.5)*.16,m[a*3+1]=1.1+(t()-.5)*.16,m[a*3+2]=(t()-.5)*.12;const j=t()*Math.PI*2,T=t(),S=.6+t()*.7,y=new B(Math.cos(j)*S,T,Math.sin(j)*S).normalize();p[a*3]=y.x,p[a*3+1]=y.y,p[a*3+2]=y.z;const w=A[Math.floor(t()*A.length)];f[a*3]=w.r,f[a*3+1]=w.g,f[a*3+2]=w.b,x[a]=1.5+t()*3.4,b[a]=.6+t()*1.6,g[a]=t()*.35}const o=new E;o.setAttribute("position",new n(m,3)),o.setAttribute("aDirection",new n(p,3)),o.setAttribute("aColor",new n(f,3)),o.setAttribute("aSpeed",new n(x,1)),o.setAttribute("aSize",new n(b,1)),o.setAttribute("aDelay",new n(g,1));const P=new L({uniforms:i,transparent:!0,depthWrite:!1,blending:V,vertexShader:`
        uniform float uTime;
        uniform float uPixelRatio;
        attribute vec3 aDirection;
        attribute vec3 aColor;
        attribute float aSpeed;
        attribute float aSize;
        attribute float aDelay;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float t = clamp(uTime * 0.16 - aDelay, 0.0, 1.1);
          float easeOut = 1.0 - pow(1.0 - min(t, 1.0), 2.4);
          vec3 p = position;
          p += aDirection * easeOut * aSpeed;
          p.y -= t * t * 2.55;
          p.x += sin(t * 5.0 + aDelay * 11.0) * 0.06;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(
            aSize * uPixelRatio * (66.0 / -mvPosition.z) * (1.0 - t * 0.3),
            1.2,
            20.0
          );
          vColor = aColor;
          vAlpha = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.5, 1.05, t));
        }
      `,fragmentShader:`
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float glow = pow(smoothstep(0.5, 0.0, d), 1.8);
          if (glow < 0.006) discard;
          gl_FragColor = vec4(vColor * 1.35, glow * vAlpha);
        }
      `});return{geometry:o,material:P}},[r,d,i]);return l.useEffect(()=>()=>{s.dispose(),u.dispose()},[s,u]),G(({clock:t})=>{i.uTime.value=t.elapsedTime}),e.jsx("points",{geometry:s,material:u,frustumCulled:!1})}function Y({onComplete:r}){const d=R(),c=N[d],i=l.useRef(!1),s=l.useRef(null);l.useEffect(()=>(s.current=window.setTimeout(()=>{i.current||(i.current=!0,r())},v.starAutoAdvanceMs),()=>{s.current!==null&&window.clearTimeout(s.current)}),[r]);const u=()=>{i.current||(i.current=!0,s.current!==null&&window.clearTimeout(s.current),r())};return e.jsxs("div",{className:"scene star-scene",children:[e.jsx("div",{className:"star-backdrop","aria-hidden":"true"}),e.jsx(O,{count:70,className:"star-scene__css-stars",seed:33}),e.jsx("div",{className:"star-burst-core","aria-hidden":"true"}),e.jsxs(F,{fallback:e.jsx(D,{variant:"star"}),cameraPosition:[0,.2,8],cameraFov:46,children:[e.jsx(M,{count:c.backgroundStars,center:[0,.4,-4],spread:[13,9,6],color:"#adc3ed",size:.5,opacity:.45,seed:71}),e.jsx(I,{count:c.starRain})]}),e.jsxs("div",{className:"star-ui ui-layer",children:[e.jsx(k,{delay:.7,children:v.chapters.star}),e.jsxs("div",{className:"star-copy",children:[e.jsx(W,{text:v.starLine,as:"h2",className:"star-line",delay:1.15,stagger:.065}),e.jsx(C.div,{className:"star-rule",initial:{scaleX:0,opacity:0},animate:{scaleX:1,opacity:.5},transition:{duration:1.4,delay:2.4,ease:[.22,1,.36,1]}})]}),e.jsx(C.div,{className:"star-continue",initial:{opacity:0,y:8},animate:{opacity:1,y:0},transition:{duration:1,delay:3.7,ease:[.22,1,.36,1]},children:e.jsxs("button",{type:"button",className:"text-button",onClick:u,children:[e.jsx("span",{children:v.starContinue}),e.jsx(X,{size:15,strokeWidth:1.4,"aria-hidden":"true"})]})})]})]})}export{Y as StarScene};
