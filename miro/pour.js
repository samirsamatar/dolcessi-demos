/* MIRO · "the pour" — macro shot of espresso blooming into cold milk (WebGL1, scroll-driven) */
(function(){
const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS=`precision highp float;
uniform vec2 R;uniform float T,P,S;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float dens(vec2 uv,float t,float pr){
 // pour front travels down the frame as P grows
 float front=1.02-pr*1.5;
 vec2 q=uv*vec2(1.6,1.25);
 vec2 w1=vec2(fbm(vec3(q*1.3,t*.07)),fbm(vec3(q*1.3+vec2(5.2,1.3),t*.07)));
 vec2 w2=vec2(fbm(vec3(q*1.7+3.*w1+vec2(1.7,9.2),t*.09)),fbm(vec3(q*1.7+3.*w1+vec2(8.3,2.8),t*.09)));
 float n=fbm(vec3(q*1.1+2.6*w2,t*.05));
 float env=exp(-pow((uv.x-.52+.06*sin(uv.y*5.+t*.4))/(.12+.5*clamp(front+.5-uv.y,0.,1.)),2.));
 float m=n+.42*clamp((uv.y-front)*2.2,-1.2,.62)+.10*env;
 float c=smoothstep(.50,.80,m);
 // the stream: a thin wobbling column from the top
 float sx=.52+.012*sin(uv.y*31.+t*3.)+.006*sin(uv.y*73.-t*5.);
 float stream=exp(-pow((uv.x-sx)/(.010+.02*(1.-uv.y)),2.))*smoothstep(front-.05,front+.18,uv.y)*step(.02,pr)*(1.-smoothstep(.82,.98,pr));
 return clamp(c+stream*.85,0.,1.);
}
void main(){
 vec2 uv=gl_FragCoord.xy/R;vec2 a=uv;float asp=R.x/R.y;a.x=(a.x-.5)*asp*.62+.5;
 float t=T;
 float d=dens(a,t,P);
 float e=1.5/R.y;
 float dx=dens(a+vec2(e*4.,0.),t,P)-d, dy=dens(a+vec2(0.,e*4.),t,P)-d;
 vec3 milk=vec3(.937,.906,.858), cream=vec3(.86,.75,.62), cara=vec3(.55,.32,.18), esp=vec3(.13,.065,.035);
 vec3 col=mix(milk,cream,smoothstep(0.,.25,d));
 col=mix(col,cara,smoothstep(.18,.55,d));
 col=mix(col,esp,smoothstep(.5,.95,d));
 // soft light from the upper left across the plumes
 float l=clamp(.5-(dx*-.6+dy*.8)*2.2,0.,1.);
 col*=.9+.2*l;
 col+=vec3(1.,.93,.82)*pow(1.-d,6.)*.06;
 // lens: depth falloff top/bottom, warm vignette, grain
 float v=smoothstep(1.25,.35,length((uv-.5)*vec2(asp*.75,1.)));
 col*=mix(.55,1.,v);
 col*=1.-.18*smoothstep(.55,1.,abs(uv.y-.5)*2.);
 col+=(h(vec3(gl_FragCoord.xy,floor(t*24.)))-.5)*.035;
 gl_FragColor=vec4(pow(col,vec3(.97)),1.);
}`;
function make(gl,t,s){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(sh);return sh}
window.MiroPour=function(canvas,opts){
  const gl=canvas.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance'});
  if(!gl)return null;
  const pr=gl.createProgram();gl.attachShader(pr,make(gl,gl.VERTEX_SHADER,VS));gl.attachShader(pr,make(gl,gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const uR=gl.getUniformLocation(pr,'R'),uT=gl.getUniformLocation(pr,'T'),uP=gl.getUniformLocation(pr,'P');
  const scale=(opts&&opts.scale)||.6;let w=0,hh=0,prog=0,shown=0,running=false,t0=performance.now(),raf=0;
  function size(){const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2)*scale;const W=Math.max(2,Math.round(r.width*d)),H=Math.max(2,Math.round(r.height*d));if(W!==w||H!==hh){w=W;hh=H;canvas.width=W;canvas.height=H;gl.viewport(0,0,W,H)}}
  let last=0;function draw(now){const dt=Math.min(.1,(now-(last||now))/1000);last=now;shown+=(prog-shown)*(1-Math.exp(-dt*5.5));size();gl.uniform2f(uR,w,hh);gl.uniform1f(uT,(now-t0)/1000);gl.uniform1f(uP,shown);gl.drawArrays(gl.TRIANGLES,0,3)}
  function loop(now){draw(now);if(running)raf=requestAnimationFrame(loop)}
  return{set(p){prog=Math.max(0,Math.min(1,p))},jump(p){prog=shown=p},start(){if(!running){running=true;raf=requestAnimationFrame(loop)}},stop(){running=false;cancelAnimationFrame(raf)},frame(p,tt){prog=shown=p;t0=performance.now()-tt*1000;draw(performance.now())}};
};
})();
