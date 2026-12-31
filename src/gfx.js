/* gfx.js - everything you see, in WebGL2.
 *
 * Drawn back to front each frame:
 *   sky     painted once per match into a texture: see skies.js
 *   dust    a small feedback texture that birds and suns glow into; it drifts,
 *           swirls and fades, so flocks leave coloured wakes and territory shows
 *   shapes  one shader for every line, ring, well, gate, spark and shock wave
 *   suns    one quad each; the engraved rays tell level and path
 *   birds   one small quad each, wings drawn by distance formulas
 * Reads the sim, never changes it.
 */
const Gfx = (() => {
  const COLORS = [[1, .74, .27], [.27, .70, 1], [1, .33, .24], [.36, .90, .62], [1, .55, .78], [.88, .92, .95]];
  const HEX = COLORS.map(c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
  const COLOR_NAMES = ['Amber', 'Azure', 'Vermilion', 'Mint', 'Rose', 'Pearl'];
  const WINGS = ['Starling', 'Moth', 'Ray', 'Dart', 'Koi', 'Spark'];
  const ASH = [.42, .52, .52];
  const SKIES = Skies.LIST.map(s => s.pal);
  const T = { GLOW: 0, RING: 1, LINE: 2, STORM: 3, WELL: 4, GATE: 5, SHOCK: 6, BOLT: 7, SPARK: 8, LANE: 9, COMET: 10, VEIL: 11, BEAMS: 12, AIM: 13, ROCK: 14, CROWN: 15 };

  let gl, cv, W = 0, H = 0, quality = 1, dpr = 1, time = 0, ok = false;
  let noise, sky, dust = [], dustW, dustH, dustSrc = 0, half = true, skyId = 0;
  let P = {}, B = {}, scene = null, glow = [], haze = null, hadGlow = true, small = false, introT = 9, lift = 0;
  const cam = { x: 800, y: 450, s: 1, rot: false, tx: 800, ty: 450, zoom: 1, tzoom: 1, fit: 1, kick: 0 };
  const look = [];          // how each player's birds look this frame
  let map = null, pad = { t: 60, b: 90, l: 20, r: 20 };
  let MX = 360, MY = 300;   // painted sky beyond the map's edges, enough for any screen shape

  // ---- shader helpers --------------------------------------------------------
  const HEAD = `#version 300 es
precision highp float; precision highp int;
`;
  const QUAD = HEAD + `layout(location=0) in vec2 q; out vec2 uv; void main(){uv=q*.5+.5;gl_Position=vec4(q,0.,1.);}`;
  /** Hand a shader pair to the driver. Asking how it went makes the browser wait, so that comes later, in built(). */
  function program(vs, fs) {
    const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.linkProgram(p); return { p, parts };
  }
  function built({ p, parts }) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { for (const o of parts) if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(o)); throw new Error('link: ' + gl.getProgramInfoLog(p)); }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); }
    return { p, u };
  }
  /** A growable list of instances with `f` floats each, four per attribute. */
  function batch(f, cap, mesh = B.quad, verts = 4) {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, cap * f * 4, gl.DYNAMIC_DRAW);
    for (let i = 0; i < f / 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, f * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    gl.bindVertexArray(null);
    return { vao, vb, f, cap, d: new Float32Array(cap * f), n: 0,
      draw(again) { if (!this.n) return; gl.bindVertexArray(vao); if (!again) { gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, this.d, gl.STREAM_DRAW, 0, this.n * f); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, verts, this.n); } };
  }
  function texture(w, h, data, opts = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, opts.internal || gl.RGBA8, w, h, 0, opts.format || gl.RGBA, opts.type || gl.UNSIGNED_BYTE, data);
    const wrap = opts.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opts.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (opts.mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  function target(w, h, opts) {
    const t = texture(w, h, null, opts), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f, w, h, good };
  }
  /** Soft tiling noise: four independent channels of cloud. */
  function cloud() {
    const N = 256, out = new Uint8Array(N * N * 4);
    for (let c = 0; c < 4; c++) {
      const sum = new Float32Array(N * N); let amp = 1;
      for (let g = 4; g <= 64; g *= 2) {
        const r = Float32Array.from({ length: g * g }, Math.random), k = g / N, row = Array.from({ length: g }, () => new Float64Array(N)), ease = new Float64Array(N);
        for (let x = 0; x < N; x++) { const u = x * k, i = Math.floor(u), a = u - i, s = ease[x] = a * a * (3 - 2 * a), i2 = (i + 1) % g; for (let j = 0; j < g; j++) row[j][x] = r[j * g + i] * (1 - s) + r[j * g + i2] * s; }
        for (let y = 0; y < N; y++) { const j = Math.floor(y * k), t = ease[y], A = row[j], B = row[(j + 1) % g], at = y * N; for (let x = 0; x < N; x++) sum[at + x] += amp * (A[x] * (1 - t) + B[x] * t); }
        amp *= .52;
      }
      let lo = 1e9, hi = -1e9; for (let i = 0; i < N * N; i++) { const v = sum[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let i = 0; i < N * N; i++) out[i * 4 + c] = (sum[i] - lo) / (hi - lo) * 255;
    }
    return texture(N, N, out, { repeat: true, mip: true });
  }

  // ---- shaders ---------------------------------------------------------------
  const WORLD = `uniform mat2 uM; uniform vec2 uC;`;
  const FS_DUST = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D D,N; uniform float t,dt; uniform vec2 px; uniform float sub;
void main(){
  vec2 f=texture(N,uv*vec2(2.1,1.3)+vec2(t*.006,-t*.004)).rg-texture(N,uv*vec2(1.7,2.0)+vec2(-t*.005,t*.007)+.37).ba;
  vec2 v=uv-f*dt*.045; vec3 c=texture(D,v).rgb*.6+(texture(D,v+vec2(px.x,0.)).rgb+texture(D,v-vec2(px.x,0.)).rgb+texture(D,v+vec2(0.,px.y)).rgb+texture(D,v-vec2(0.,px.y)).rgb)*.1;
  o=vec4(max(c*exp(-dt*1.05)-sub,0.),1.);}`;
  // The soft part of the backdrop (dust, haze) has no fine detail, so it is worked out at a quarter of the
  // size. rgb: glowing dust, a: how much of the painted sky shows.
  const FS_VEIL = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D D,N; uniform mat2 uI; uniform vec2 uC,lo,sz; uniform float t,beat;
void main(){
  vec2 w=uC+uI*(uv*2.-1.), u=(w-lo)/sz; vec3 d=texture(D,u).rgb; float edge=smoothstep(0.,.06,u.x)*smoothstep(1.,.94,u.x)*smoothstep(0.,.06,u.y)*smoothstep(1.,.94,u.y);
  float n=texture(N,w*.0021+vec2(t*.008,t*.003)).r, m=texture(N,w*.0052-vec2(t*.006,-t*.009)+n*.25).g, hz=texture(N,w*.00085+vec2(t*.0035,-t*.002)).b;
  d*=edge*(.22+1.9*pow(m*.55+n*.5,2.)); vec3 c=(1.-exp(-d*1.25))*(.92+.08*beat)+vec3(.9,1.,1.)*pow(max(0.,dot(d,vec3(.33))-.5),2.)*.06; o=vec4(c,(.72+.62*hz)*.62);}`;
  // The sky sways very slowly and smoothly, so the sway is worked out at the corners of a coarse grid
  // and blended between them. Doing it per pixel looks the same and costs four sines a pixel.
  const GX = 24, GY = 14;
  const VS_COMP = HEAD + `layout(location=0) in vec2 q; out vec2 uv,at; uniform mat2 uI; uniform vec2 uC,lo,sz; uniform float t;
void main(){ uv=q*.5+.5; vec2 w=uC+uI*q; vec2 dr=vec2(sin(w.y*.0052+t*.21)+sin(w.x*.0031-t*.13),sin(w.x*.0047-t*.17)+sin(w.y*.0036+t*.11)); at=(w-lo)/sz+dr*vec2(.00055,.00075); gl_Position=vec4(q,0.,1.);}`;
  const FS_COMP = HEAD + `in vec2 uv,at; out mediump vec4 o; uniform mediump sampler2D S,V;
void main(){ mediump vec4 v=texture(V,uv); mediump vec2 e=uv-.5; o=vec4((texture(S,at).rgb*v.a+v.rgb)*(1.-dot(e,e)*.75),1.);}`;

  const VS_SHAPE = HEAD + `layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; layout(location=4) in vec4 d;
${WORLD} out vec2 p; flat out vec2 e; flat out int ty; flat out float sd; flat out vec4 col,pr;
void main(){p=q*a.zw;e=a.zw;ty=int(b.z+.5);sd=b.w;col=c;pr=d; vec2 w=a.xy+vec2(b.x*p.x-b.y*p.y,b.y*p.x+b.x*p.y); gl_Position=vec4(uM*(w-uC),0.,1.);}`;
  const FS_SHAPE = HEAD + `in vec2 p; flat in vec2 e; flat in int ty; flat in float sd; flat in vec4 col,pr; out vec4 o; uniform float t; uniform sampler2D N;
const float TAU=6.28318;
void main(){ float d=length(p), a=0., R=e.x; vec3 c=col.rgb; float add=1.; float aa=max(fwidth(p.x),fwidth(p.y))+.0001;//BRANCHES
  if(ty==0){ a=exp(-d*d/(R*R)*5.); a*=smoothstep(R,R*.7,d);}
  else if(ty==1){ float w=pr.y; a=smoothstep(w+aa,w-aa*.5,abs(d-pr.x)); if(pr.z>0.){float ang=atan(p.y,p.x)/TAU, s=abs(fract(ang*pr.z+t*pr.w)-.5); a*=smoothstep(.34,.28,s);} a+=exp(-abs(d-pr.x)*.28)*.18; a*=smoothstep(R,R*.92,d);}
  else if(ty==2){ float w=pr.x, x=p.x+e.x; a=smoothstep(w+aa,max(0.,w-aa*.5),abs(p.y)); if(pr.y>0.){ float s=fract((x-t*pr.z)/pr.y); a*=smoothstep(.62,.5,s)*smoothstep(0.,.1,s);} a+=exp(-abs(p.y)*.35)*.22; a*=smoothstep(0.,8.,e.x-abs(p.x)); if(pr.w>0.){ float g=x/(2.*e.x); a*=1.+3.*exp(-pow((g-fract(t*pr.w))*9.,2.)); } }
  else if(ty==3){ float an=atan(p.y,p.x), n=texture(N,vec2(an/TAU*2.,d*.012-t*.05)).r; float r=R*.2; float body=smoothstep(r+aa,r-aa,d);
    float k=abs(fract(an/TAU*12.+t*.03)-.5)*2.; float sp=smoothstep(0.,.12,k-(d-r*1.15)/(r*(1.1+pr.x*1.6)))*step(r*1.15,d);
    a=body+sp*.9+exp(-(d-r)/r*1.4)*step(r,d)*(.35+pr.x); c=mix(col.rgb,vec3(1.),body*smoothstep(.35,.7,n)+pr.x*.4); add=mix(1.,.2,body); a*=smoothstep(R,R*.8,d);}
  else if(ty==4){ float an=atan(p.y,p.x), q=d/R; float s=texture(N,vec2(an/TAU*3.+pow(q,-.45)*.9+t*.05,q*1.1-t*.035)).r; float s2=.5+.5*sin(an*3.+pow(q,-.6)*7.+t*1.1);
    float ring=exp(-pow((d-R*.15)/(R*.028),2.)); a=(pow(s,2.)*.8+s2*.16)*smoothstep(1.,.25,q)*smoothstep(.1,.22,q)*.75+ring; 
    float line=abs(fract(q*7.-t*.12)-.5); a+=smoothstep(.06,.0,line)*.13*smoothstep(1.,.6,q); 
    float hole=smoothstep(R*.135+aa,R*.135-aa,d); c=mix(c,vec3(1.),ring*.7); o=vec4(c*a*col.a*(1.-hole),hole*.96); return;}
  else if(ty==5){ float an=atan(p.y,p.x)/TAU; a=0.; for(int i=0;i<3;i++){ float r=R*(.44-.1*float(i)), dir=i==1?-1.:1.; float s=abs(fract(an*(i==1?5.:3.)+t*.12*dir)-.5); a+=smoothstep(1.5+aa,1.5-aa,abs(d-r))*smoothstep(.4,.34,s);} 
    float sw=texture(N,vec2(an*2.+d*.02,d*.02-t*.12)).g; a+=smoothstep(R*.45,0.,d)*(sw*.9+.1)+exp(-abs(d-R*.44)*.12)*.25; a*=smoothstep(R,R*.75,d);}
  else if(ty==6){ float w=pr.y; float x=d-pr.x; a=smoothstep(w,0.,abs(x))*(x>0.?1.:.8)+smoothstep(-w*7.,0.,x)*step(x,0.)*.28; float an=atan(p.y,p.x); a*=.75+.5*texture(N,vec2(an/TAU*4.,sd)).r; a*=smoothstep(R,R*.96,d);}
  else if(ty==7){ float x=(p.x+e.x)*.02; float j=(texture(N,vec2(x*.6+sd,t*3.)).r-.5)*e.y*1.2*smoothstep(0.,12.,e.x-abs(p.x)); float y=abs(p.y-j); a=smoothstep(1.6,.4,y)+exp(-y*.35)*.5; a*=smoothstep(0.,3.,e.x-abs(p.x)); c=mix(c,vec3(1.),smoothstep(2.,.2,y)*.8);}
  else if(ty==8){ float x=p.x/e.x, y=p.y/e.y; a=smoothstep(1.,0.,abs(y)/(.12+.88*smoothstep(-1.,.8,x)))*smoothstep(1.,.7,x)*smoothstep(-1.,.9,x); c=mix(c,vec3(1.),a*a*.7);}
  else if(ty==9){ float x=p.x, y=p.y/e.y; float v=fract((x+abs(p.y)*.9-t*44.)/54.); float ch=smoothstep(.0,.08,v)*smoothstep(.2,.12,v)*smoothstep(1.,.5,abs(y))*.55; float n=texture(N,vec2((x-t*70.)*.0022,y*.16+sd)).r; a=ch+pow(n,3.)*.9*smoothstep(1.,.2,abs(y)); float ed=smoothstep(1.4,.3,abs(abs(p.y)-e.y*.92)); a+=ed*.28; a*=smoothstep(0.,70.,e.x-abs(p.x));}
  else if(ty==10){ float x=p.x/e.x,y=p.y; float core=smoothstep(15.+aa,15.-aa,length(vec2(p.x-e.x*.62,p.y))); float back=e.x*.62-p.x; float n=texture(N,vec2(p.x*.004+t*.5,p.y*.013)).r; float w=13.+back*.05; float tail=back>0.?exp(-back/(e.x*.55))*smoothstep(w,0.,abs(y))*(.4+1.1*n):0.; float hd=length(vec2(p.x-e.x*.62,p.y)); a=core+tail+exp(-hd*.05)*.45; c=mix(c,vec3(1.),core*.75+tail*.3); a*=smoothstep(1.,.8,abs(x))*smoothstep(e.y,e.y*.5,abs(y));}
  else if(ty==11){ float q=d/pr.x; float f=pow(clamp(q,0.,1.),5.)*step(q,1.); float an=atan(p.y,p.x); float hx=texture(N,p*.006+vec2(t*.03,-t*.02)).r; a=f*.5+smoothstep(1.8,.4,abs(d-pr.x))+step(q,1.)*smoothstep(.02,.0,abs(fract(hx*5.)-.5))*.35; a+=exp(-abs(d-pr.x)*.15)*.3; a*=smoothstep(R,R*.9,d);}
  else if(ty==12){ // light thrown out of a sun as it ignites. Drawn at a quarter of the size, so -2 keeps the noise as sharp as at full size
    float an=atan(p.y,p.x)/TAU, q=d/R; float n=texture(N,vec2(an*5.+sd,q*.12-pr.x*.25),-2.).r*.6+texture(N,vec2(an*13.-sd,q*.08-pr.x*.4),-2.).g*.55; float fr=smoothstep(pr.x*1.15,pr.x*.35,q); a=pow(n,3.4)*3.2*fr*(1.-pr.x)*smoothstep(1.,.6,q)+exp(-q*q*30.)*(1.-pr.x)*(1.-pr.x)*1.6; c=mix(c,vec3(1.3),exp(-q*5.)*.7); }
  else if(ty==14){ float an=atan(p.y,p.x); float r=R*(.62+.12*sin(an*3.+sd*7.)+.09*sin(an*5.-sd*13.)+.05*sin(an*8.+sd*3.)); float body=smoothstep(aa,-aa,d-r); vec2 l=vec2(col.a>0.?-.6:0.,-.7); float n=texture(N,p*.02+sd).r; float li=smoothstep(-.7,.9,dot(p/R,vec2(-.7,-.7))+(n-.5)*.9); float fac=smoothstep(.05,.0,abs(fract(n*5.)-.5)); c=mix(vec3(.05,.045,.05),col.rgb,li)+fac*.06; c+=col.rgb*smoothstep(3.*aa+.8,0.,abs(d-r))*.5; o=vec4(c*body,body); return; }
  else if(ty==15){ // the mark over a sun that decides the level: a slow laurel of ticks
    float an=atan(p.y,p.x)/TAU; float u=an*24.+t*.35; float s=abs(fract(u)-.5); float k=mod(floor(u),2.); float dd=abs(d-pr.x-k*3.); a=smoothstep(5.5+aa,5.5-aa,dd)*smoothstep(.17,.10,s)+smoothstep(1.1+aa,1.1-aa,abs(d-pr.x+9.))*.7+exp(-abs(d-pr.x)*.09)*.16; a*=smoothstep(R,R*.93,d); }
  else if(ty==13){ float an=atan(p.y,p.x)/TAU; float s=abs(fract(an*32.+t*.06)-.5); a=smoothstep(1.6+aa,1.6-aa,abs(d-pr.x))*smoothstep(.4,.3,s); a+=smoothstep(pr.x,0.,d)*.12+smoothstep(1.5,.3,min(abs(p.x),abs(p.y)))*step(d,pr.x)*step(pr.x*.8,d); float g=pr.x*(1.-pr.y); a+=smoothstep(2.4,.6,abs(d-g))*pr.z; }
//END
  a*=col.a; o=vec4(c*a,a*(1.-add));}`;
  // Which of three batches draws a shape. Thin things and plain sprites get tiny shaders. Rings are drawn
  // as bands that hug the circle: as squares, a ward's range alone would shade a sixth of a phone's screen.
  const THIN = [T.GLOW, T.LINE, T.BOLT, T.SPARK], RINGS = [T.RING, T.SHOCK, T.CROWN], HEAVY = [T.STORM, T.WELL, T.GATE, T.LANE, T.COMET, T.VEIL, T.AIM, T.ROCK], SOFT = [T.BEAMS];
  const ROUTE = []; THIN.forEach(t => ROUTE[t] = 'thin'); RINGS.forEach(t => ROUTE[t] = 'ring'); HEAVY.forEach(t => ROUTE[t] = 'heavy'); SOFT.forEach(t => ROUTE[t] = 'soft');
  /** The shape shader with only the branches these types need. */
  function shapeShader(types) {
    const [head, rest] = FS_SHAPE.split('//BRANCHES'), [mid, tail] = rest.split('//END');
    const own = mid.split(/\n {2}(?:else )?if\(ty==/).slice(1).filter(b => types.includes(parseInt(b)));
    return head + own.map((b, i) => '\n  ' + (i ? 'else ' : '') + 'if(ty==' + b).join('') + tail;
  }
  // Most of a square around a round thing is empty, and empty pixels cost as much as full ones. Suns get their
  // corners cut off; a bird is a square for the body and a thin strip for the trail behind it (-2: as long as the trail is).
  const DISC = [-1, -.505, -1, .505, -.505, -1, -.505, 1, .505, -1, .505, 1, 1, -.505, 1, .505], BIRD = [-2, -.26, -2, .26, -1, -.26, -1, .26, -1, -1, -1, 1, 1, -1, 1, 1];
  const SEGS = 80;
  const VS_RING = HEAD + `layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; layout(location=4) in vec4 d;
${WORLD} out vec2 p; flat out vec2 e; flat out int ty; flat out float sd; flat out vec4 col,pr;
void main(){ e=a.zw;ty=int(b.z+.5);sd=b.w;col=c;pr=d; float r=d.x; vec2 lim=ty==${T.SHOCK}?vec2(r-d.y*7.-1.,r+d.y+1.):ty==${T.CROWN}?vec2(r-15.,r+22.):vec2(r-d.y-11.,r+d.y+11.);
  float an=q.x*6.2831853, rr=q.y<.5?max(0.,lim.x):min(lim.y,a.z)/cos(3.14159/${SEGS}.); p=vec2(cos(an),sin(an))*rr; vec2 w=a.xy+vec2(b.x*p.x-b.y*p.y,b.y*p.x+b.x*p.y); gl_Position=vec4(uM*(w-uC),0.,1.);}`;

  const VS_SUN = HEAD + `layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; layout(location=4) in vec4 d; layout(location=5) in vec4 e;
${WORLD} out vec2 p; flat out vec4 A,Bb,C,D,E; void main(){p=q*(e.z>.5?max(2.32,1.36+(.53+.17*min(b.w,3.4))*(c.x>1.5&&c.x<2.5?1.5:1.1)):2.35);A=a;Bb=b;C=c;D=d;E=e; gl_Position=vec4(uM*(a.xy+p*a.z-uC),0.,1.);}`;
  // A: x y radius pulse | B: rgb level | C: path hp job size | D: claim rgb, claim | E: seed figure lit flash
  const FS_SUN = HEAD + `in vec2 p; flat in vec4 A,Bb,C,D,E; out vec4 o; uniform float t; uniform sampler2D N; uniform vec2 dn;
const float TAU=6.28318;
float arc(float d,float r,float w,float aa,float an,float f){return smoothstep(w+aa,w-aa,abs(d-r))*step(an,f);}
float h1(float x){return fract(sin(x*91.7)*437.58);}
void main(){ float d=length(p), aa=fwidth(d)*.8+.0001, an=atan(p.y,p.x); vec3 col=Bb.rgb; float lv=Bb.w, lit=E.z, pul=A.w, sd=E.x; float tided=step(1.5,E.y), fg=step(.75,fract(E.y*.5)*2.), sl=clamp(fract(E.y)*2.,0.,1.); pul*=1.-sl;
  vec3 c=vec3(0.); float al=0.;
  float body=smoothstep(1.+aa,1.-aa,d);
  if(d<1.1){ // a turning globe: longitude slides with time, contour lines engraved on it
    float z=sqrt(max(0.,1.-d*d)); float tl=.35+sd*.6; vec2 r=vec2(p.x*cos(tl)-p.y*sin(tl),p.x*sin(tl)+p.y*cos(tl));
    vec2 q=vec2(atan(r.x,z+.0001)/TAU+t*(lit>.5?.016:.004)+sd,asin(clamp(r.y,-1.,1.))/3.1416+sd*.7);
    float n0=textureLod(N,q*vec2(2.,1.)+vec2(0.,t*.006),0.).r; float n1=textureLod(N,q*vec2(3.,1.6)+(n0-.5)*.22+vec2(0.,-t*.01),0.).g; float n2=textureLod(N,q*vec2(7.,3.4)+(n1-.5)*.12-vec2(t*.013,0.),0.).b;
    float n=n0*.34+n1*.42+n2*.24; n=smoothstep(.22,.78,n);
    float w=fwidth(n*7.)+.001, ln=1.-smoothstep(0.,1.6*w,abs(fract(n*7.)-.5)); ln*=smoothstep(.0,.35,z);
    vec3 deep=mix(col*col,col,.3)*.36, mid=col*.88, hotc=mix(col,vec3(1.,.97,.90),.45)*1.04;
    float nb=n+pul*.07; vec3 hot=mix(deep,mid,smoothstep(.22,.46,nb)*.75+smoothstep(.40,.44,nb)*.25); hot=mix(hot,hotc,smoothstep(.62,.88,nb)*.7+smoothstep(.70,.735,nb)*.3); hot+=mix(col,vec3(1.),.4)*ln*.20;
    hot*=.70+.34*z; hot+=mix(col,vec3(1.),.25)*pow(1.-z,2.6)*(.50+pul*.25);   // bright limb
    vec3 cold=vec3(.040,.070,.074)+vec3(.12,.18,.18)*n*z+ln*vec3(.12,.17,.165); cold+=vec3(.16,.22,.21)*pow(max(0.,dot(normalize(vec3(p,z)),normalize(vec3(-.5,-.6,.6)))),6.)*.5;
    // an unlit sun fills with the colour of whoever feeds it
    float lvl=-1.05+2.1*D.w; float side=dot(p,vec2(dn.y,-dn.x)); float y=-dot(p,dn)+(.05*sin(side*7.+t*3.)+.03*sin(side*12.-t*4.3))*step(.001,D.w); float fill=smoothstep(aa*2.,-aa*2.,y-lvl)*step(.001,D.w);
    vec3 liq=D.rgb*(.45+.75*n)+D.rgb*smoothstep(.10,0.,abs(y-lvl))*1.3; cold=mix(cold,liq,fill);
    float cres=smoothstep(.0,.16,length(p-vec2(-.42,-.18))-.92); hot=mix(hot,col*(.10+.10*n)+mix(col,vec3(1.),.4)*cres*.75,sl); vec3 b=mix(cold,hot,lit); b=mix(b,mix(col,vec3(1.),.7)*1.5,E.w*E.w*.9); c=b*body; al=body; }
  float at=C.x;
  if(lit<.5){ float s=abs(fract(an/TAU*28.+t*.012)-.5); float r=smoothstep(.045+aa,.045-aa,abs(d-1.14))*smoothstep(.36,.28,s); vec3 rc=mix(vec3(.50,.62,.60),D.rgb*1.3,smoothstep(0.,.3,D.w)); c+=rc*r*.8; c+=vec3(.3,.4,.4)*smoothstep(.05,0.,abs(d-1.))*.35;
    c+=D.rgb*exp(-max(0.,d-1.)*2.4)*D.w*.5*(1.-body); }
  if(lit>.5||at>.5){
    float o1=d-1.; if(lit<.5){ col=mix(vec3(.66,.76,.80),D.rgb*1.2,smoothstep(0.,.4,D.w)*.8); lv=1.2; } float out1=(1.-body);
    c+=col*exp(-o1*o1*30.)*out1*.22*lit;
    // prominences: loops of fire that rise off the edge and fall back
    if(lit>.5&&d>.93&&d<1.75) for(float i=0.;i<floor(lv+.5);i++){ float per=5.+2.*h1(sd+i*3.7), k=(t+h1(sd*2.+i)*9.)/per, id=floor(k), life=fract(k); float a0=h1(id*1.7+i*5.1+sd)*TAU; vec2 q=vec2(p.x*cos(a0)+p.y*sin(a0),-p.x*sin(a0)+p.y*cos(a0)); float g=sin(life*3.14159); float w=.13+.10*h1(id+i), hh=.12+.34*g*(.6+.6*h1(id*2.3+i));
      vec2 e=vec2((q.x-.97)/hh,q.y/w); float r=length(e); float lo=smoothstep(.22,.0,abs(r-1.)*min(hh,w)*2.2)*step(.95,d)*step(0.,q.x); float fl=.6+.8*texture(N,vec2(atan(e.y,e.x)*.25-t*.12,id*.13)).r; c+=mix(col,vec3(1.),.35)*lo*g*fl*.85; }
    // engraved ring and rays: count and length show the level, shape shows the path
    float ri=1.2, n=6.+4.*floor(lv+.5)+(at>.5&&lv<1.5?2.:0.), rot=t*.022; float breathe=.05*sin(t*1.3+floor((an/TAU+rot/TAU*2.)*n)*2.1); float len=(.24+.17*min(lv,3.4)+(at>.5?.09:0.)+pul*.13+breathe)*(1.-sl*.62); float k=0.;
    if(at>2.5&&at<3.5) rot+=(d-1.)*.75; 
    float u=(an/TAU+rot/TAU*2.)*n; float id=mod(floor(u),2.); u=fract(u); float tri=1.-abs(2.*u-1.);
    if(at<.5){ float L=len*(id<.5?1.:.68); float wv=id>.5?.12*sin((d-ri)*24.-t*3.):0.; tri=1.-abs(2.*fract(u+wv*.5)-1.); k=(tri*.95-(d-ri)/L)*L; }
    else if(at<1.5) k=ri+len*.95*sqrt(max(0.,sin(u*3.14159)))-d; 
    else if(at<2.5){ k=(pow(tri,1.7)*1.35-(d-ri)/len)*len*.5; }
    else if(at<3.5) k=(tri-(d-ri)/(len*1.15))*len; 
    else k=min(ri+len*.62-d,(tri-.42)*.35); 
    float ray=smoothstep(-aa,aa,k)*smoothstep(ri-aa,ri+aa,d); float hol=at>.5&&at<1.5?smoothstep(.05,.05+aa*2.,k):0.; float edge=smoothstep(aa*3.,0.,abs(k))*ray;
    float shine=.5+.5*sin(d*9.-t*4.+id*2.); vec3 rc=mix(col,vec3(1.),.10+.30*smoothstep(ri+len,ri,d)+.16*shine*pul); ray*=1.-hol*.62; if(lit<.5) rc*=.88; c=mix(c,rc,ray*.86*(1.-al)); c+=mix(col,vec3(1.),.6)*edge*.20*(1.-al); al=max(al,ray*.65);
    c+=mix(col,vec3(1.),.35)*smoothstep(.026+aa,.026-aa,abs(d-1.11))*(.55+pul*.3)*lit;
    if(at>1.5&&at<2.5) c+=col*smoothstep(.02+aa,.02-aa,abs(d-ri-len*1.42))*.8;
    // the third step sets a spark on the tip of every ray
    if(fract(C.w+.05)>.3&&at>.5){ float b=length(vec2((u-.5)*TAU*d/n,d-ri-len*1.12)); c+=mix(col,vec3(1.),.75)*(smoothstep(.045+aa,.045-aa,b)*1.2+exp(-b*b*160.)*.35); }
  }
  float ta=fract(atan(dot(p,vec2(-dn.y,dn.x)),-dot(p,dn))/TAU+1.);
  if(lit>.5&&C.y<.995){ c*=1.-.45*smoothstep(1.05,1.1,d)*smoothstep(1.3,1.25,d); c=mix(c,vec3(1.,.97,.9),arc(d,1.175,.055,aa,ta,C.y)); c+=vec3(.9,.25,.15)*arc(d,1.175,.04,aa,1.-ta,1.-C.y)*.7; }
  if(C.z>=0.){ c+=vec3(1.3)*arc(d,2.12,.035,aa,ta,C.z)+col*smoothstep(.02+aa,.02-aa,abs(d-2.12))*.4; float hd=length(p-2.12*(-dn*cos(C.z*TAU)+vec2(-dn.y,dn.x)*sin(C.z*TAU))); c+=mix(col,vec3(1.),.6)*exp(-hd*hd*60.)*1.2; }
  float zs=floor(C.w+.05), up=floor(fract(C.w+.05)*10.);      // how many upgrades it has room for, and how many it has
  for(float i=0.;i<zs;i++){ vec2 sdv=vec2(-dn.y,dn.x); vec2 m=dn*(lit>.5?2.02:1.55)+sdv*(i-(zs-1.)*.5)*.3; float q=length(p-m); float f=smoothstep(.085+aa,.085-aa,q)*(i<up?1.:0.)+smoothstep(.028+aa,.028-aa,abs(q-.085)); c+=mix(vec3(.6,.72,.7),mix(col,vec3(1.),.5),lit)*f*.95; }
  if(tided>.5){ vec2 mq=p-dn*-1.95; float md=length(mq)/.17; float mo=smoothstep(1.+aa*6.,1.-aa*6.,md); float cr2=smoothstep(-.05,.05,length(mq/.17-vec2(.55*(1.-sl)+2.*0.,0.)*(sl>.5?1.:2.4))-.92); vec3 mc=mix(vec3(.75,.88,.86),col,.25); c+=mc*mo*(sl>.5?max(.12,cr2):1.)*.9; }
  if(lit>.5&&d>1.1) c=min(c,vec3(1.35)); o=vec4(c*clamp(A.z*10.,0.,1.),al*clamp(A.z*10.,0.,1.));}`;

  // The soft light around lit suns: streaming corona and four long glints. Drawn into the quarter-size
  // haze, because it covers a lot of sky and has no hard edges to lose.
  const VS_CORONA = HEAD + `layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; layout(location=4) in vec4 d; layout(location=5) in vec4 e;
${WORLD} out vec2 p; flat out vec4 A,Bb,E; void main(){p=q*3.9*step(.5,e.z);A=a;Bb=b;E=e; gl_Position=vec4(uM*(a.xy+p*a.z-uC),0.,1.);}`;
  const FS_CORONA = HEAD + `in vec2 p; flat in vec4 A,Bb,E; out vec4 o; uniform float t; uniform sampler2D N;
void main(){ float d=length(p), o1=max(0.,d-1.), ang=atan(p.y,p.x)/6.28318; vec3 col=Bb.rgb; float lv=Bb.w, pul=A.w, sd=E.x, fg=step(.75,fract(E.y*.5)*2.), sl=clamp(fract(E.y)*2.,0.,1.); pul*=1.-sl;
  float reach=1.55-.16*lv-pul*.18, f1=texture(N,vec2(ang*4.+sd,d*.13-t*.035)).r, f2=texture(N,vec2(ang*9.-sd,d*.10-t*.06)).g, f3=texture(N,vec2(ang*2.+t*.01,d*.3-t*.05)).b;
  float fil=pow(f1*.55+f2*.55,2.6)*2.1*(.55+.9*f3), cor=exp(-o1*reach*1.35)*(.20+fil*.62)*smoothstep(3.9,1.6,d); vec3 c=col*cor*(.50+pul*.30+fg*.18)*(1.-sl*.75);
  vec2 g=vec2(p.x*.924-p.y*.383,p.x*.383+p.y*.924); float w=15.-lv*2., gl1=exp(-abs(g.y)*w)*exp(-abs(g.x)*1.15)+exp(-abs(g.x)*w)*exp(-abs(g.y)*1.15); c+=mix(col,vec3(1.),.5)*gl1*(.04+.04*lv+pul*.18+E.w*1.1)*smoothstep(3.9,3.,d);
  o=vec4(c*1.12*smoothstep(.7,1.02,d),0.);}`;

  const VS_BIRD = HEAD + `layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c;
${WORLD} out vec2 p; flat out vec4 K; flat out vec3 S; void main(){p=vec2(q.x<-1.5?-1.-2.6*c.w:q.x,q.y);K=b;S=c.yzw; vec2 v=p*c.x; gl_Position=vec4(uM*(a.xy+vec2(a.z*v.x-a.w*v.y,a.w*v.x+a.z*v.y)-uC),0.,1.);}`;
  const FS_BIRD = HEAD + `in vec2 p; flat in vec4 K; flat in vec3 S; out vec4 o; uniform float t,calm;
float seg(vec2 p,vec2 a,vec2 b,float r0,float r1){vec2 v=b-a,w=p-a;float h=clamp(dot(w,v)/dot(v,v),0.,1.);return length(w-v*h)-mix(r0,r1,h);}
void main(){ float armour=mod(S.y,2.), picked=step(1.5,S.y); float ph=K.w, f=sin(t*(11.+ph*5.)+ph*40.); vec2 q=vec2(p.x,abs(p.y)); float d; int s=int(S.x+.5);
  if(s==0){ vec2 el=vec2(.02-.05*f,.30), tp=vec2(-.34-.12*f,.62+.16*f); d=min(seg(q,vec2(.12,0.),el,.12,.09),seg(q,el,tp,.09,.015)); d=min(d,seg(q,vec2(.34,0.),vec2(-.42,0.),.075,.03)); }
  else if(s==1){ float w=.62+.12*f; float e1=max(q.x-(.34-q.y*.25),-(q.x+.10+sin(min(q.y/w,1.)*3.14)*.22)); d=max(e1,q.y-w); d=min(d,length(q-vec2(-.30,.24))-.17); d=max(d,-(length(q-vec2(.05,.36))-.09)); }
  else if(s==2){ d=max((q.x*.9+q.y*(.85-.1*f)-.36),-(q.x+.16-q.y*.42)); d=min(d,seg(vec2(p.x,p.y+.05*sin(p.x*8.+t*6.)),vec2(-.1,0.),vec2(-.78,0.),.035,.008)); }
  else if(s==3){ d=max(q.x*.42+q.y-.32,-(q.x+.5-q.y*.55)); }
  else if(s==4){ float y=p.y+.10*sin(p.x*5.5-t*9.-ph*9.)*(.55-p.x); d=length(vec2((p.x-.12)*.5,y))-.17-.02*p.x; d=min(d,max(abs(y)-(-p.x-.28)*.75,max(-p.x-.72,p.x+.28))); }
  else { float r=length(p); d=(abs(p.x)*abs(p.y)*9.+r*.9)-.52-.08*f; d*=.6; }
  float aa=fwidth(p.x)*1.1; float m=smoothstep(aa,-aa*.6,d); vec3 col=K.rgb; float r=length(p);
  vec3 c=mix(col,vec3(1.),.16+.42*smoothstep(.42,0.,r)+armour*.1)*m; c=mix(c,vec3(.80,.86,.92)*m,picked*.86); c+=col*exp(-r*r*4.6)*.20*calm*(1.-picked*.5)*smoothstep(1.,.75,r);
  if(armour>.5) c+=mix(col,vec3(1.),.6)*smoothstep(aa,0.,abs(length(p-vec2(-.55,0.))-1.02)-.035)*step(.18,p.x)*.9;
  if(S.z>0.){ float L=2.6*S.z+.8, x=clamp(-(p.x+.15)/L,0.,1.); float w=.17*(1.-x)+.02; float tl=smoothstep(w,0.,abs(p.y+sin(p.x*3.+t*7.+ph*20.)*.05*x))*pow(1.-x,1.8)*step(p.x,-.15); c+=mix(col,vec3(1.),.35*(1.-x))*tl*(.40+.45*step(1.2,S.z)); }
  o=vec4(c,m*.55);}`;
  const VS_POINT = HEAD + `layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 lo,sz; uniform float k; out vec4 c; void main(){c=b;gl_Position=vec4((a.xy-lo)/sz*2.-1.,0.,1.);gl_PointSize=a.z*k;}`;
  const FS_POINT = HEAD + `in vec4 c; out vec4 o; void main(){float d=length(gl_PointCoord-.5)*2.;o=vec4(c.rgb*c.a*pow(max(0.,1.-d),1.5),1.);}`;

  const VS_STAR = HEAD + `layout(location=0) in vec4 a; layout(location=1) in vec4 b; ${WORLD} uniform float t,k; uniform sampler2D S; uniform vec2 lo,sz; out vec4 c; out float z;
void main(){ float tw=.55+.45*sin(t*(.6+b.w*2.4)+b.w*50.)*sin(t*(.31+b.w)+b.w*9.); vec2 w=a.xy+uC*b.z*-.10*0.+vec2(t*b.z*1.6,0.); z=a.w; c=vec4(b.rgb*0.+mix(vec3(.75,.90,1.),vec3(1.,.90,.74),fract(b.w*7.3)),tw*a.w); gl_Position=vec4(uM*(w-uC),0.,1.); gl_PointSize=a.z*k*(.75+.25*tw); c*=textureLod(S,(w-lo)/sz,0.).a;}`;
  const FS_STAR = HEAD + `in vec4 c; in float z; out vec4 o; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float r=dot(p,p); float v=exp(-r*90.)*1.5+exp(-r*14.)*.28; v+=(exp(-abs(p.x)*42.)*exp(-abs(p.y)*5.)+exp(-abs(p.y)*42.)*exp(-abs(p.x)*5.))*.55*smoothstep(.45,1.,z); v*=smoothstep(1.,.5,r); o=vec4(c.rgb*v*c.a,0.);}`;
  const FS_DOWN = HEAD + `in vec2 uv; out mediump vec4 o; uniform mediump sampler2D S; uniform vec2 px; uniform float first; void main(){ mediump vec3 c=texture(S,uv).rgb*4.; c+=texture(S,uv+px).rgb+texture(S,uv-px).rgb+texture(S,uv+vec2(px.x,-px.y)).rgb+texture(S,uv-vec2(px.x,-px.y)).rgb; c*=.125; if(first>.5){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(.62,1.25,m); c=min(c,vec3(5.)); } o=vec4(c,1.);}`;
  const FS_UP = HEAD + `in vec2 uv; out mediump vec4 o; uniform mediump sampler2D S; uniform vec2 px; uniform mediump float g; void main(){ mediump vec3 c=texture(S,uv+vec2(px.x*2.,0.)).rgb+texture(S,uv-vec2(px.x*2.,0.)).rgb+texture(S,uv+vec2(0.,px.y*2.)).rgb+texture(S,uv-vec2(0.,px.y*2.)).rgb; c+=2.*(texture(S,uv+px).rgb+texture(S,uv-px).rgb+texture(S,uv+vec2(px.x,-px.y)).rgb+texture(S,uv-vec2(px.x,-px.y)).rgb); o=vec4(c/12.*g,1.);}`;
  const FS_POST = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D S,G; uniform vec2 res; 
uniform vec4 rp[8]; uniform vec3 wl[3];
 uniform float t,lift;
void main(){ vec2 x=uv*res, off=vec2(0.);
  for(int i=0;i<8;i++){ if(rp[i].w<=0.) break; vec2 v=x-rp[i].xy; float d=length(v)+.001, w=rp[i].z*.16+10., k=(d-rp[i].z)/w; off-=v/d*exp(-k*k)*rp[i].w; }
  for(int i=0;i<3;i++){ if(wl[i].z<=0.) continue; vec2 v=x-wl[i].xy; float d=length(v)+.001, R=wl[i].z; if(d<R*5.) off-=v/d*R*R/max(d,R)*.55*smoothstep(R*5.,R*1.2,d)*smoothstep(R*.8,R*1.05,d); }
  vec2 q=(x+off)/res; float ab=min(1.,length(off)*.05); vec3 c=texture(S,q).rgb; if(ab>.02){ vec2 e=off/res*.16; c.r=texture(S,q+e).r; c.b=texture(S,q-e).b; }
  c+=texture(G,q).rgb*.42; c*=1.+lift;
  float m=max(c.r,max(c.g,c.b))+.0001; float y=m<.55?m:.55+.45*(1.-exp(-(m-.55)/.45)); c*=y/m; c=mix(c,vec3(y),smoothstep(1.5,4.5,m)*.7);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2))+t)*43758.5)-.5)/255.; o=vec4(c,1.);}`;

  // The same without anything that bends light, which is nearly always. Only bright pixels need the curve.
  const FS_LITE = HEAD + `in vec2 uv; out mediump vec4 o; uniform mediump sampler2D S,G; uniform float t; uniform mediump float lift;
void main(){ mediump vec3 c=(texture(S,uv).rgb+texture(G,uv).rgb*.42)*(1.+lift); mediump float m=max(c.r,max(c.g,c.b))+.0001;
  if(m>=.55){ mediump float y=.55+.45*(1.-exp(-(m-.55)/.45)); c=mix(c*(y/m),vec3(y),smoothstep(1.5,4.5,m)*.7); }
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2))+t)*43758.5)-.5)/255.; o=vec4(c,1.);}`;

  const VS_TEXT = HEAD + `layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; ${WORLD} uniform vec2 scr; out vec2 uv; flat out vec3 col; void main(){ uv=vec2(mix(b.x,b.y,q.x*.5+.5),.5-q.y*.5); col=c.rgb; vec2 px=a.zw+vec2(q.x*b.z,-q.y*b.w); gl_Position=vec4(uM*(a.xy-uC)+px/scr*vec2(2.,-2.),0.,1.);}`;
  const FS_TEXT = HEAD + `in vec2 uv; flat in vec3 col; out vec4 o; uniform sampler2D S; void main(){ vec2 g=texture(S,uv).rg; float a=max(g.g,min(1.,g.r*1.5)*.85); o=vec4(col*g.g,a);}`;
  // Digits come from a small picture: red holds a soft shadow, green the letter itself.
  let digits = null; const GLYPH = {}, FS = 56, AW = 1400;
  function makeDigits() {
    const c = document.createElement('canvas'), pad = 14, chars = '0123456789?'; c.width = AW; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, AW, 96); g.font = `700 ${FS}px "Alegreya Sans", sans-serif`; g.textBaseline = 'alphabetic'; let x = 0;
    for (const ch of chars) { const w = Math.ceil(g.measureText(ch).width); GLYPH[ch] = { u0: x / AW, u1: (x + w + pad * 2) / AW, w, full: w + pad * 2 }; g.save(); g.beginPath(); g.rect(x, 0, w + pad * 2, 96); g.clip(); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#f00'; g.shadowColor = '#f00'; g.shadowBlur = 10; for (let i = 0; i < 3; i++) g.fillText(ch, x + pad, 66); g.shadowBlur = 0; g.fillStyle = '#0f0'; g.fillText(ch, x + pad, 66); g.restore(); x += w + pad * 2 + 4; }
    ['', 'brood', 'ward', 'gale', 'anvil'].forEach((k, i) => {      // red: a dark disc, green: a rim and the emblem
      if (!k) return; g.fillStyle = '#f00'; g.beginPath(); g.arc(x + 48, 48, 44, 0, 7); g.fill(); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#0f0'; g.lineWidth = 3.5; g.beginPath(); g.arc(x + 48, 48, 41, 0, 7); g.stroke();
      g.translate(x + 18, 18); g.scale(2.5, 2.5); g.lineWidth = 2.1; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(ICON[k])); g.restore(); GLYPH['*' + i] = { u0: x / AW, u1: (x + 96) / AW, w: 96, full: 96 }; x += 100;
    });
    if (digits) gl.deleteTexture(digits); digits = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, digits); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  /** The emblem of the path a sun is on, or paying for, up and to the left of it: pale while unlit, in its owner's colour once lit. */
  function badge(s, p, c) {
    if (B.text.n >= B.text.cap) return; const g = GLYPH['*' + (s.att || s.job.k)], R = s.r * cam.s, z = Math.max(10.5, Math.min(17, R * .66)), o = R * 1.16 + z * .55, d = B.text.d; let i = B.text.n++ * 12;
    d[i++] = p.x; d[i++] = p.y; d[i++] = -o; d[i++] = -o; d[i++] = g.u0; d[i++] = g.u1; d[i++] = z; d[i++] = z; d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i] = 1;
  }
  /** str centred on a map position, moved by (ox, oy) screen pixels. */
  function text(wx, wy, ox, oy, str, size, col) {
    const k = size / FS, d = B.text.d; let w = 0; for (const ch of str) w += GLYPH[ch].w; let x = ox - w * k / 2;
    for (const ch of str) { const g = GLYPH[ch]; if (B.text.n >= B.text.cap) return; let i = B.text.n++ * 12; d[i++] = wx; d[i++] = wy; d[i++] = x + g.w * k / 2; d[i++] = oy; d[i++] = g.u0; d[i++] = g.u1; d[i++] = g.full * k / 2; d[i++] = 48 * k; d[i++] = col[0]; d[i++] = col[1]; d[i++] = col[2]; d[i] = 1; x += g.w * k; }
  }

  // ---- set-up ----------------------------------------------------------------
  function init(canvas) {
    cv = canvas;
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return false;
    const setup = () => {
      small = !!gl.getExtension('EXT_color_buffer_float'); half = !!gl.getExtension('EXT_color_buffer_half_float') || small; gl.getExtension('OES_texture_float_linear');
      B.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      P = { sky: program(QUAD, HEAD + Skies.SHADER), dust: program(QUAD, FS_DUST), comp: program(VS_COMP, FS_COMP), thin: program(VS_SHAPE, shapeShader(THIN)), ring: program(VS_RING, shapeShader(RINGS)), heavy: program(VS_SHAPE, shapeShader(HEAVY)), soft: program(VS_SHAPE, shapeShader(SOFT)), veil: program(QUAD, FS_VEIL), text: program(VS_TEXT, FS_TEXT), postLite: program(QUAD, FS_LITE), sun: program(VS_SUN, FS_SUN), corona: program(VS_CORONA, FS_CORONA), bird: program(VS_BIRD, FS_BIRD), point: program(VS_POINT, FS_POINT), star: program(VS_STAR, FS_STAR), down: program(QUAD, FS_DOWN), up: program(QUAD, FS_UP), post: program(QUAD, FS_POST) };
      for (const k in P) P[k] = built(P[k]);
      scene = haze = null; glow = [];
      { const v = []; for (let i = 0; i <= SEGS; i++) v.push(i / SEGS, 0, i / SEGS, 1); B.band = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B.band); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); }
      const mesh = v => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); return b; };
      const layer = (thin, heavy) => ({ thin: batch(16, thin), ring: batch(16, 600, B.band, (SEGS + 1) * 2), heavy: batch(16, heavy) }); B.low = layer(800, 1600); B.high = layer(2600, 300); B.haze = { soft: batch(16, 64) };
      B.text = batch(12, 900); B.suns = batch(20, 80, mesh(DISC), 8); B.birds = batch(12, MAX_UNITS, mesh(BIRD), 8);
      const v = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, POINTS * 32, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null);
      B.points = { vao: v, vb, d: new Float32Array(POINTS * 8), n: 0 };
      const sv = gl.createVertexArray(), sb = gl.createBuffer(); gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null); B.stars = { vao: sv, vb: sb, n: 0 };
      B.full = gl.createVertexArray(); gl.bindVertexArray(B.full); gl.bindBuffer(gl.ARRAY_BUFFER, B.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
      const gv = [], gi = []; for (let y = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) { gv.push(x / GX * 2 - 1, y / GY * 2 - 1); if (x < GX && y < GY) { const a = y * (GX + 1) + x, b = a + GX + 1; gi.push(a, a + 1, b, b, a + 1, b + 1); } }
      B.grid = gl.createVertexArray(); gl.bindVertexArray(B.grid); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gv), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(gi), gl.STATIC_DRAW); gl.bindVertexArray(null);
      noise = cloud(); makeDigits(); if (document.fonts) document.fonts.load(`700 ${FS}px "Alegreya Sans"`).then(() => { if (ok) makeDigits(); }, () => { }); ok = true; if (map) setMap(map, skyId);
    };
    setup();
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; });
    cv.addEventListener('webglcontextrestored', setup);
    resize(); return true;
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, fixed && quality === 1 ? 3 : 2.25) * quality;
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
    cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr)); fit(true);
  }
  function setPad(p) { pad = p; fit(); }
  function fit(now) {
    if (!map) return;
    const w = W - pad.l - pad.r, h = H - pad.t - pad.b; cam.rot = h > w * 1.05 && map.w > map.h * 1.2;
    const mw = (cam.rot ? map.h : map.w) + 26, mh = (cam.rot ? map.w : map.h) + 16;
    cam.fit = Math.min(w / mw, h / mh); if (now) cam.s = cam.fit * cam.zoom;
    clampCam(); if (now) { cam.x = cam.tx; cam.y = cam.ty; }
  }
  function clampCam() {
    // Fully zoomed out, the map sits centred in the space the buttons leave free.
    const s = cam.fit * cam.tzoom, ox = (pad.r - pad.l) / 2 / s, oy = (pad.b - pad.t) / 2 / s;
    const cx = map.w / 2 + (cam.rot ? -oy : ox), cy = map.h / 2 + (cam.rot ? ox : oy);
    const z = 1 - 1 / cam.tzoom, rx = map.w / 2 * z, ry = map.h / 2 * z;
    cam.tx = Math.max(cx - rx, Math.min(cx + rx, cam.tx)); cam.ty = Math.max(cy - ry, Math.min(cy + ry, cam.ty));
  }
  function zoomAt(f, sx, sy) {
    const a = toWorld(sx, sy, true); cam.tzoom = Math.max(1, Math.min(3.2, cam.tzoom * f));
    const b = toWorld(sx, sy, true); cam.tx += a.x - b.x; cam.ty += a.y - b.y; clampCam();
  }
  function pan(dx, dy) { const s = cam.fit * cam.tzoom; if (cam.rot) { cam.tx += dy / s; cam.ty -= dx / s; } else { cam.tx -= dx / s; cam.ty -= dy / s; } clampCam(); }
  function resetCam() { cam.tzoom = cam.zoom = 1; cam.tx = map ? map.w / 2 : 800; cam.ty = map ? map.h / 2 : 450; fit(true); }
  /** Screen pixels to map position and back. Portrait screens see the map turned a quarter. */
  function toWorld(sx, sy, goal) {
    const s = goal ? cam.fit * cam.tzoom : cam.s, x = (sx - W / 2) / s, y = (sy - H / 2) / s, cx = goal ? cam.tx : cam.x, cy = goal ? cam.ty : cam.y;
    return cam.rot ? { x: cx - y, y: cy + x } : { x: cx + x, y: cy + y };
  }
  function toScreen(wx, wy) {
    const x = (wx - cam.x) * cam.s, y = (wy - cam.y) * cam.s;
    return cam.rot ? { x: W / 2 + y, y: H / 2 - x } : { x: W / 2 + x, y: H / 2 + y };
  }

  function paint(kind, w, h, seed) {
    gl.viewport(0, 0, w.px, h.px); gl.disable(gl.BLEND); gl.useProgram(P.sky.p); const u = P.sky.u, c = SKIES[kind % SKIES.length];
    gl.uniform3fv(u.c0, c[0]); gl.uniform3fv(u.c1, c[1]); gl.uniform3fv(u.c2, c[2]); gl.uniform2f(u.size, w.map, h.map); gl.uniform1f(u.seed, seed); gl.uniform1i(u.kind, kind % SKIES.length); bindTex(0, noise, u.N); full();
  }
  const pics = new Map();
  /** A small picture of a backdrop, as a data URL. */
  function thumb(kind, w = 420, h = 236) {
    const key = kind + 'x' + w; if (pics.has(key)) return pics.get(key); if (!ok) return '';
    const t = target(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); paint(kind, { px: w, map: 1900 }, { px: h, map: 1069 }, kind * 11 + 5); const d = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); for (let i = 3; i < d.length; i += 4) d[i] = 255; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); const url = c.toDataURL('image/jpeg', .86); pics.set(key, url); return url;
  }
  /** Tumbling rocks along the reefs. Placed by a fixed recipe, so editing a map does not reshuffle them. */
  function layRocks(m) {
    rocks = []; const C2 = SKIES[skyId % SKIES.length][2], rc = [C2[0] * .55 + .12, C2[1] * .55 + .12, C2[2] * .55 + .12]; let q = 1; const R = () => { q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; const t = Math.imul(q ^ (q >>> 13), 0x5bd1e995); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
    for (const r of m.reefs || []) {
      q = 7; const L = r.r ? r.r * 6.283 : Math.hypot(r.x2 - r.x1, r.y2 - r.y1), n = Math.round(L / 13), nx = r.r ? 0 : (r.y2 - r.y1) / L, ny = r.r ? 0 : (r.x1 - r.x2) / L;
      for (let i = 0; i < n; i++) { const u = i / n, j = (R() - .5) * 26, a = u * 6.283, z = R(), t = R() * 6.283, w = (R() - .5) * .5; const x = r.r ? r.x + Math.cos(a) * (r.r + j) : r.x1 + (r.x2 - r.x1) * u + j * nx, y = r.r ? r.y + Math.sin(a) * (r.r + j) : r.y1 + (r.y2 - r.y1) * u + j * ny; if ((r.gaps || []).some(g => Math.hypot(x - g[0], y - g[1]) < g[2] + 4)) continue; rocks.push({ x, y, s: 7 + z * z * 20, a: t, w, c: rc }); }
    }
  }
  /** The map changed a little (the editor): same sky, same view, new furniture. */
  function refresh(m) { map = m; layRocks(m); introT = 9; }
  function setMap(m, skyNo) {
    map = m; skyId = skyNo || 0; vis.clear(); layRocks(m);
    beams.length = halo.length = shapesNow.length = 0; pop.clear(); parts.length = 0; shocks.length = 0; bolts.length = 0; flash.clear(); grow.clear(); figLit.clear();
    if (!ok) return;
    const square = m.w < m.h * 1.2; MX = Math.max(360, ((square ? 3000 : 2500) - m.w) / 2); MY = Math.max(280, ((square ? 3000 : 1500) - m.h) / 2);
    const sw = m.w + MX * 2, sh = m.h + MY * 2;
    if (sky) { gl.deleteTexture(sky.t); gl.deleteFramebuffer(sky.f); }
    const tw = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), Math.round(Math.sqrt(5e6 * sw / sh))); sky = target(tw, Math.round(tw * sh / sw));
gl.bindFramebuffer(gl.FRAMEBUFFER, sky.f); paint(skyId, { px: sky.w, map: sw }, { px: sky.h, map: sh }, (m.name || '').length * 3.7 + skyId * 11 + 1);
    for (const d of dust) { gl.deleteTexture(d.t); gl.deleteFramebuffer(d.f); }
    const ns = 340, sd = new Float32Array(ns * 8); for (let i = 0; i < ns; i++) { const big = Math.random() < .13; sd.set([Math.random() * sw - MX, Math.random() * sh - MY, big ? 34 + Math.random() * 34 : 9 + Math.random() * 10, big ? .75 + Math.random() * .5 : .35 + Math.random() * .4, 0, 0, Math.random(), Math.random()], i * 8); }
    gl.bindBuffer(gl.ARRAY_BUFFER, B.stars.vb); gl.bufferData(gl.ARRAY_BUFFER, sd, gl.STATIC_DRAW); B.stars.n = ns; introT = 0;
    dustW = Math.round(sw / 5.6); dustH = Math.round(dustW * sh / sw);
    const o = half ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : {}; dust = [target(dustW, dustH, o), target(dustW, dustH, o)];
    fresh = true; softDt = 0; if (!dust[0].good) { half = false; dust = [target(dustW, dustH), target(dustW, dustH)]; }
    resetCam();
  }
  /** The full-size HDR picture and the ladder of ever smaller ones that make the glow. */
  function targets(post) {
    const w4 = Math.max(2, Math.ceil(cv.width / 4)), h4 = Math.max(2, Math.ceil(cv.height / 4)), drop = g => { if (g) { gl.deleteTexture(g.t); gl.deleteFramebuffer(g.f); } };
    if (!haze || haze.w !== w4 || haze.h !== h4) { fresh = true; drop(haze); haze = target(w4, h4, half ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : {}); }
    if (!post || (scene && scene.w === cv.width && scene.h === cv.height)) return;
    fresh = true; for (const g of [scene, ...glow]) drop(g);
    // 11-bit floats hold the same light in half the memory traffic, which is what phones run out of first.
    let o = small ? { internal: gl.R11F_G11F_B10F, format: gl.RGB, type: gl.HALF_FLOAT } : half ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : {}; scene = target(cv.width, cv.height, o);
    if (!scene.good && small) { small = false; drop(scene); o = half ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : {}; scene = target(cv.width, cv.height, o); }
    glow = []; for (let w = w4, h = h4, i = 0; i < 4; i++) { glow.push(target(w, h, o)); w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); }
  }
  function bindTex(u, t, loc) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, u); }
  /** Start a picture that will be covered completely. */
  const ALL = [36064];     // COLOR_ATTACHMENT0
  function onto(g) { gl.bindFramebuffer(gl.FRAMEBUFFER, g.f); gl.invalidateFramebuffer(gl.FRAMEBUFFER, ALL); gl.viewport(0, 0, g.w, g.h); }
  function full() { gl.bindVertexArray(B.full); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

  // ---- instance writers --------------------------------------------------------
  function shape(layer, x, y, hw, hh, c, s, type, seed, col, a, p0 = 0, p1 = 0, p2 = 0, p3 = 0) {
    const b = layer[ROUTE[type]];
    if (b.n >= b.cap) return; const d = b.d; let i = b.n++ * 16;
    d[i++] = x; d[i++] = y; d[i++] = hw; d[i++] = hh; d[i++] = c; d[i++] = s; d[i++] = type; d[i++] = seed; d[i++] = col[0]; d[i++] = col[1]; d[i++] = col[2]; d[i++] = a; d[i++] = p0; d[i++] = p1; d[i++] = p2; d[i] = p3;
  }
  function line(b, x1, y1, x2, y2, w, type, col, a, p0, p1, p2, p3) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1; shape(b, (x1 + x2) / 2, (y1 + y2) / 2, L / 2, w, dx / L, dy / L, type, 0, col, a, p0, p1, p2, p3);
  }
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

  // ---- effects -----------------------------------------------------------------
  let rocks = []; const vis = new Map(), beams = [], halo = [], shapesNow = [], pop = new Map(), parts = [], shocks = [], bolts = [], flash = new Map(), grow = new Map(), figLit = new Map();
  const PMAX = 1100, POINTS = MAX_UNITS + 600;
  function spark(x, y, vx, vy, col, life, size) { if (parts.length < PMAX) parts.push({ x, y, vx, vy, col, t: life, life, size }); }
  function burst(x, y, n, sp, col, life, size) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (.35 + Math.random() * .9); spark(x, y, Math.cos(a) * v, Math.sin(a) * v, col, life * (.6 + Math.random() * .7), size); } }
  function shock(x, y, r, col, life, w, a = 1, bend = 0) { shocks.push({ x, y, r, col, t: 0, life, w, a, bend, now: 0, s: Math.random() }); }
  /** Embers drawn back into the sun that threw them. */
  function embers(s, col, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 90 + Math.random() * 150; if (parts.length < PMAX) parts.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col, t: 1.7, life: 1.7, size: 5, home: s }); } }
  /** A sun caving in: it shrinks, trembles and swallows the light around it. Returns its size. */
  function caveIn(s, p, c, al, dt) {
    const u = Math.max(0, Math.min(1, 1 - (s.fall - al) / RULES.fallTime)), R = s.r * (5.2 - 3.6 * u); flash.set(s.i, .15 + u * u * .85);
    for (let k = Math.floor(dt * 150 + Math.random()); k > 0 && parts.length < PMAX; k--) { const a = Math.random() * 6.283, d = R * (.75 + Math.random() * .4), x = Math.cos(a), y = Math.sin(a), v = d / .38; parts.push({ x: p.x + x * d, y: p.y + y * d, vx: -x * v - y * 60, vy: -y * v + x * 60, col: Math.random() < .3 ? [1.6, 1.6, 1.6] : c, t: .36, life: .36, size: 7 }); }
    shape(B.high, p.x, p.y, R + 20, R + 20, 1, 0, T.SHOCK, .4, c, .35 + u * .5, R, 5 + u * 5); p.x += (Math.random() - .5) * 5 * u; p.y += (Math.random() - .5) * 5 * u; return 1 - .78 * u * u;
  }
  /** Turn what happened in the sim this tick into light. */
  function events(sim, ev, colorOf) {
    // While nothing is being drawn (a host's hidden tab, say) effects would only pile up.
    if (halo.length > 160) halo.length = 0; if (beams.length > 30) beams.length = 0; if (shocks.length > 90) shocks.splice(0, 60); if (bolts.length > 90) bolts.length = 0;
    for (const e of ev) {
      const s = sim.suns[e[1]];
      switch (e[0]) {
        case 'clash': { const a = colorOf(e[3]), b = colorOf(e[4]); for (let i = 0; i < 3; i++) burst(e[1], e[2], 1, 90, i & 1 ? a : b, .42, 5); break; }
        case 'claim': spark(e[4], e[5], 0, 0, colorOf(e[2]), .3, 7); grow.set(e[1], .5); break;
        case 'strike': burst(e[3], e[4], 2, 70, colorOf(e[2]), .35, 5); flash.set(e[1], Math.max(flash.get(e[1]) || 0, .3)); break;
        case 'fed': grow.set(e[1], .7); if (Math.random() < .5) burst(s.x, s.y, 1, 60, colorOf(s.owner), .5, 5); break;
        case 'capture': { const c = colorOf(e[2]); beams.push({ s, col: c, t: 0, life: 1.25, a: Math.random() * 6 }); burst(s.x, s.y, 40, 260, c, 1, 9); burst(s.x, s.y, 16, 120, [1.6, 1.6, 1.6], .8, 6); embers(s, c, 26); shock(s.x, s.y, s.r * 7.5, c, 1.1, 10, 1.2, 26); shock(s.x, s.y, s.r * 4, [1.4, 1.4, 1.4], .5, 5, .8); flash.set(e[1], 1); pop.set(e[1], 0); lift = Math.max(lift, .10); if (e[3] >= 0) burst(s.x, s.y, 24, 330, colorOf(e[3]), .8, 7); break; }
        case 'grown': { const c = colorOf(e[2]); beams.push({ s, col: c, t: 0, life: 1, a: Math.random() * 6 }); embers(s, c, 34); shock(s.x, s.y, s.r * 5.5, c, .9, 9, 1.1, 16); flash.set(e[1], 1); pop.set(e[1], 0); break; }
        case 'attuned': { const c = colorOf(e[2]); for (let i = 0; i < 3; i++) shock(s.x, s.y, s.r * (3 + i * 1.3), c, .6 + i * .2, 4); burst(s.x, s.y, 28, 150, [1.4, 1.4, 1.4], .8, 6); embers(s, c, 18); flash.set(e[1], 1); pop.set(e[1], .3); break; }
        case 'fall': { const c = colorOf(e[2]); shock(s.x, s.y, s.r * 3, [1.2, 1.2, 1.2], .4, 4, .8); flash.set(e[1], .5); break; }
        case 'collapse': {      // everything it had drawn in comes out at once
          const c = colorOf(e[2]); lift = Math.max(lift, .20); shock(s.x, s.y, s.r * 5, [2, 2, 2], .45, 14, 1, 34); shock(s.x, s.y, s.r * 9, c, 1.1, 12, 1.2, 26); shock(s.x, s.y, s.r * 13, c, 1.7, 7, .6);
          shapesNow.push({ x: s.x, y: s.y, r: s.r * 5, col: c, t: .45 }); burst(s.x, s.y, 80, 380, c, 1.2, 10); burst(s.x, s.y, 36, 190, [1.7, 1.7, 1.7], .9, 7); for (let i = 0; i < 2; i++) beams.push({ s, col: c, t: -i * .1, life: 1.3, a: i * 2.4 }); flash.set(e[1], 1); pop.set(e[1], 0); break;
        }
        case 'comet': { const c = colorOf(e[2]); burst(s.x, s.y, 70, 280, c, 1.1, 10); shock(s.x, s.y, 190, c, 1, 10); break; }
        case 'bolt': { const p = e[2]; let x = s.x, y = s.y; for (let i = 0; i < p.length; i += 2) { bolts.push({ x1: x, y1: y, x2: p[i], y2: p[i + 1], col: colorOf(s.owner), t: .24, s: Math.random() }); burst(p[i], p[i + 1], 4, 90, colorOf(s.owner), .35, 5); x = p[i]; y = p[i + 1]; } grow.set(e[1], 1); break; }
        case 'flare': { const c = colorOf(e[1]); lift = .22; const FR = e[4] || RULES.flareRadius; shock(e[2], e[3], FR * 1.25, [2, 2, 2], .55, 18, 1, 34); shapesNow.push({ x: e[2], y: e[3], r: FR * 1.5, col: c, t: .5 }); shock(e[2], e[3], FR * 1.7, c, .9, 9); burst(e[2], e[3], 90, 260, c, .9, 10); burst(e[2], e[3], 30, 120, [1, 1, 1], .7, 8); break; }
        case 'wave': shock(e[1], e[2], 170, [1, 1, 1.05], 1.1, 10, .9, 10); burst(e[1], e[2], 30, 200, colorOf(sim.wild.indexOf(true)), 1, 8); break;
        case 'snuffed': { const c = colorOf(e[2]); burst(s.x, s.y, 40, 210, c, 1.1, 8); shock(s.x, s.y, s.r * 5, [.7, .75, .8], 1, 9); flash.set(e[1], .7); break; }
        case 'titan': { const c = colorOf(e[2]); lift = .25; for (let i = 0; i < 4; i++) shock(s.x, s.y, 240 + i * 110, i & 1 ? [1.4, 1.4, 1.4] : c, 1 + i * .35, 14, 1, 30); burst(s.x, s.y, 160, 420, c, 1.6, 12); for (let i = 0; i < 3; i++) beams.push({ s, col: c, t: -i * .12, life: 1.9, a: i * 2 }); embers(s, c, 60); break; }
        case 'storm': shock(s.x, s.y, 110, [1.2, 1.4, 1.5], .7, 10, 1, 14); burst(s.x, s.y, 30, 200, [.9, 1.1, 1.2], .8, 7); break;
        case 'beat': for (const q of sim.suns) if (q.owner >= 0 && q.kind === KIND.SUN && q.level > 0) { halo.push({ s: q, t: 0 }); } break;
        case 'over': sim.suns.forEach((q, i) => { if (q.owner >= 0) setTimeout(() => { shock(q.x, q.y, q.r * 8, colorOf(q.owner), 1.3, 10, 1.2, 18); beams.push({ s: q, col: colorOf(q.owner), t: 0, life: 1.6, a: i }); burst(q.x, q.y, 24, 260, colorOf(q.owner), 1.3, 9); }, i * 90); }); break;
        case 'gate': burst(e[2], e[3], 2, 60, colorOf(e[1]), .4, 5); break;
        case 'well': spark(e[2], e[3], 0, 0, colorOf(e[1]), .25, 7); break;
        case 'burn': burst(e[2], e[3], 2, 60, colorOf(e[1]), .5, 6); break;
        case 'figure': figLit.set(e[1], 0); for (const i of sim.figs[e[1]].s) { const q = sim.suns[i]; shock(q.x, q.y, q.r * 3.6, colorOf(e[2]), .9, 5); } break;
      }
    }
  }

  /** In the dark you see as far as your suns and birds do. Returns how clearly a spot is seen, 0 to 1. */
  const LOOK = 150, FAR = 270;
  function sight(sim, me) {
    const C = 60, gw = Math.ceil((map.w + 400) / C), gh = Math.ceil((map.h + 400) / C); if (!dark || dark.length !== gw * gh) dark = new Float32Array(gw * gh); dark.fill(0);
    const put = (x, y, R) => { const x0 = Math.max(0, Math.floor((x + 200 - R) / C)), x1 = Math.min(gw - 1, Math.floor((x + 200 + R) / C)), y0 = Math.max(0, Math.floor((y + 200 - R) / C)), y1 = Math.min(gh - 1, Math.floor((y + 200 + R) / C)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot((i + .5) * C - 200 - x, (j + .5) * C - 200 - y), v = Math.min(1, Math.max(0, (R - d) / 70)); if (v > dark[j * gw + i]) dark[j * gw + i] = v; } };
    for (const s of sim.suns) if (s.owner >= 0 && sim.ally(s.owner, me)) put(s.x, s.y, FAR);
    const cells = new Set(); for (let i = 0; i < sim.n; i++) if (sim.tgt[i] >= 0 && sim.ally(sim.own[i], me)) { const k = Math.floor(sim.x[i] / C) * 1000 + Math.floor(sim.y[i] / C); if (!cells.has(k)) { cells.add(k); put(sim.x[i], sim.y[i], LOOK); } }
    const at = (i, j) => dark[Math.max(0, Math.min(gh - 1, j)) * gw + Math.max(0, Math.min(gw - 1, i))];
    return (x, y) => { const u = (x + 200) / C - .5, v = (y + 200) / C - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  }
  let dark = null;

  // ---- the frame -----------------------------------------------------------------
  /** view: { alpha: 0..1 between ticks, colorOf, wingOf, sel: Set of suns, flock: Set of bird numbers, zone, lasso, tally, drag, aim, beat } */
  /** One instance for every bird, and a point of dust behind it. By far the busiest loop of a frame: it is a
   * function of its own, works on plain numbers and makes no objects, so the browser compiles it well and
   * leaves nothing behind to clean up. half: with very many birds, which half of them leaves dust this time (-1: all). */
  function drawBirds(sim, view, al, glow, half, size, flock, seen) {
    const X = sim.x, Y = sim.y, PX = sim.px, PY = sim.py, VX = sim.vx, VY = sim.vy, QX = sim.pvx, QY = sim.pvy, own = sim.own, tgt = sim.tgt, hp = sim.hp, ph = sim.ph, fast = sim.fast, id = sim.id, N = sim.n;
    const ud = B.birds.d, pd = B.points.d, arc = al * (1 - al) / TPS / 2, still = .020 * glow, going = .060 * glow, room = pd.length, dusty = softTurn; let ui = 0, pi = B.points.n * 8;
    for (let p = 0; p < sim.np; p++) { const q = look[p] || (look[p] = { r: 0, g: 0, b: 0, wing: 0, gust: false, see: true, mine: false }), c = view.colorOf(p); q.r = c[0]; q.g = c[1]; q.b = c[2]; q.wing = view.wingOf(p); q.gust = !!sim.pl[p].gust; q.see = !seen || !!sim.ally(p, view.me); q.mine = !!flock && p === view.me; }
    for (let i = 0; i < N; i++) {
      const wx = VX[i] - QX[i], wy = VY[i] - QY[i], x = PX[i] + (X[i] - PX[i]) * al - wx * arc, y = PY[i] + (Y[i] - PY[i]) * al - wy * arc, q = look[own[i]]; let z = size;
      if (!q.see) { const see = seen(x, y); if (see <= 0) continue; z *= see; }
      const vx = QX[i] + wx * al, vy = QY[i] + wy * al, L = Math.sqrt(vx * vx + vy * vy) || 1, fly = tgt[i] >= 0, tough = hp[i] > 1, picked = q.mine && flock.has(id[i]); if (tough) z *= 1.15; if (picked) z *= 1.1;
      ud[ui] = x; ud[ui + 1] = y; ud[ui + 2] = vx / L; ud[ui + 3] = vy / L; ud[ui + 4] = q.r; ud[ui + 5] = q.g; ud[ui + 6] = q.b; ud[ui + 7] = ph[i]; ud[ui + 8] = z; ud[ui + 9] = q.wing; ud[ui + 10] = (tough ? 1 : 0) + (picked ? 2 : 0); ud[ui + 11] = !fly ? 0 : fast[i] || q.gust ? 1.7 : .75; ui += 12;
      if (dusty && (half < 0 || (i & 1) === half) && pi < room) { pd[pi] = x; pd[pi + 1] = y; pd[pi + 2] = fly ? 11 : 8; pd[pi + 3] = 0; pd[pi + 4] = q.r; pd[pi + 5] = q.g; pd[pi + 6] = q.b; pd[pi + 7] = fly ? going : still; pi += 8; }
    }
    B.points.n = pi / 8; B.birds.n = ui / 12;
  }
  /** Sparks and embers: move them, and draw each as a dot or, when fast, as a streak. There can be a thousand,
   * so they are written straight into the buffer, in the order shape() uses. */
  function drawSparks(dt, step) {
    const b = B.high.thin, d = b.d, pd = B.points.d, dr = Math.exp(-dt * 2.6); let o = b.n * 16, pi = B.points.n * 8;
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i], c = q.col; q.t -= dt; if (q.t <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      q.vx *= dr; q.vy *= dr;
      if (q.home) { const h = q.home, hx = h.x - q.x, hy = h.y - q.y, hd = Math.sqrt(hx * hx + hy * hy) || 1, g = 420 * (1 - q.t / q.life) * dt; q.vx += (hx / hd - hy / hd * .8) * g; q.vy += (hy / hd + hx / hd * .8) * g; if (hd < h.r && q.t < q.life * .8) { grow.set(h.i, Math.min(.6, (grow.get(h.i) || 0) + .06)); q.t = 0; } }
      q.x += q.vx * dt; q.y += q.vy * dt; const u = q.t / q.life, v = Math.sqrt(q.vx * q.vx + q.vy * q.vy), slow = v < 8;
      if (o < d.length) {
        d[o] = q.x; d[o + 1] = q.y; d[o + 2] = slow ? q.size * (1.6 - u * .6) : q.size * (.5 + v * .012); d[o + 3] = slow ? d[o + 2] : q.size * .34 * u + .8; d[o + 4] = slow ? 1 : q.vx / v; d[o + 5] = slow ? 0 : q.vy / v; d[o + 6] = slow ? T.GLOW : T.SPARK; d[o + 7] = 0;
        d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]; d[o + 11] = u; d[o + 12] = d[o + 13] = d[o + 14] = d[o + 15] = 0; o += 16;
      }
      if (softTurn && i % 3 === 0 && pi < pd.length) { pd[pi] = q.x; pd[pi + 1] = q.y; pd[pi + 2] = 9; pd[pi + 3] = 0; pd[pi + 4] = c[0]; pd[pi + 5] = c[1]; pd[pi + 6] = c[2]; pd[pi + 7] = .06 * step * u; pi += 8; }
    }
    b.n = o / 16; B.points.n = pi / 8;
  }
  /* Dust, haze and glow are blurs, and nobody can tell whether a blur moved 60 or 120 times a second. On a
   * fast screen they take turns: dust and haze in one frame, glow in the next. When the view itself moves they
   * must keep up with it, and after a change of map or size (fresh) every one of them has to be made anew. */
  let frameNo = 0, softDt = 0, fresh = true, softTurn = true, glowTurn = true; const seenFrom = { x: 0, y: 0, s: 1 };
  function takeTurns(dt) {
    const n = dt > .014 ? 1 : Math.max(1, Math.floor(hz / every / 58)), k = ++frameNo % n, q = seenFrom, moving = Math.abs(cam.s / q.s - 1) * W > .2 || (Math.abs(cam.x - q.x) + Math.abs(cam.y - q.y)) * cam.s > .2;
    softDt += dt; softTurn = fresh || moving || k === 0; glowTurn = fresh || moving || k === n >> 1; fresh = false; if (softTurn) { q.x = cam.x; q.y = cam.y; q.s = cam.s; }
  }
  function draw(sim, view, dt) {
    if (!ok || !map || !sky) return;
    if (stale) { stale = false; resize(); }     // here, not after drawing, or the picture would blink
    const post = glowOn && !view.covered; targets(post); if (post !== hadGlow) fresh = true; hadGlow = post;
    time += dt; introT += dt; const k = 1 - Math.exp(-dt * 12); cam.zoom += (cam.tzoom - cam.zoom) * k; cam.s = cam.fit * cam.zoom; cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k; takeTurns(dt);
    const { colorOf } = view, al = view.alpha, beat = view.beat || 0, S = sim.suns, low = B.low, high = B.high; for (const q of [low, high]) q.thin.n = q.ring.n = q.heavy.n = 0; B.suns.n = B.birds.n = 0; B.points.n = 0; B.haze.soft.n = 0;
    const ip = s => ({ x: s.x - s.dx * (1 - al), y: s.y - s.dy * (1 - al) });
    const pt = (x, y, size, c, a) => { const q = B.points; if (!softTurn || q.n >= POINTS) return; const d = q.d; let i = q.n++ * 8; d[i++] = x; d[i++] = y; d[i++] = size; d[i++] = 0; d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i] = a; };
    const step = Math.min(3, softDt * 60);      // points only go into the dust, so they count for all the time since its last turn

    // map furniture
    for (const c of map.currents || []) { const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1); shape(low, (c.x1 + c.x2) / 2, (c.y1 + c.y2) / 2, L / 2, c.w, (c.x2 - c.x1) / L, (c.y2 - c.y1) / L, T.LANE, c.y1 * .01, [.62, .86, .84], .5); }
    for (const w of map.wells || []) shape(low, w.x, w.y, 170, 170, 1, 0, T.WELL, 0, [.82, .93, .90], .6);
    (map.gates || []).forEach((g, i) => { const c = i ? [.75, .95, .70] : [.70, .92, 1]; line(low, g[0], g[1], g[2], g[3], 8, T.LINE, c, .10, .7, 12, 0, 0); for (const e of [0, 2]) shape(low, g[e], g[e + 1], 62, 62, 1, 0, T.GATE, i, c, .85); });
    // reefs: a belt of tumbling rocks, open at the gaps
    for (const r of rocks) { const a = r.a + time * r.w, w = Math.sin(time * .5 + r.a * 9) * 2.5; shape(low, r.x + w, r.y - w, r.s, r.s, Math.cos(a), Math.sin(a), T.ROCK, r.a, r.c, 1); }
    // figures: dotted while open, a bright running line once held
    sim.figs.forEach((f, i) => {
      const held = f.own >= 0; let lit = figLit.get(i) || 0; lit = held ? Math.min(1, lit + dt * 1.3) : 0; figLit.set(i, lit);
      const who = held ? sim.suns[f.s[0]].owner : -1, c = held && who >= 0 ? mix(colorOf(who), [1, 1, 1], .35) : [.62, .76, .72];
      for (let j = 0; j + 1 < f.s.length; j++) {
        const a = ip(S[f.s[j]]), b = ip(S[f.s[j + 1]]), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, r1 = S[f.s[j]].r * 1.9 / L, r2 = 1 - S[f.s[j + 1]].r * 1.9 / L; if (r2 <= r1) continue;
        const P1 = [a.x + dx * r1, a.y + dy * r1], P2 = [a.x + dx * r2, a.y + dy * r2];
        const dr = Math.max(0, Math.min(1, (introT - .7 - j * .18) / .6)); if (dr <= 0) continue; line(low, P1[0], P1[1], P1[0] + (P2[0] - P1[0]) * dr, P1[1] + (P2[1] - P1[1]) * dr, 10, T.LINE, c, held ? .2 : .36, 1, 14, 0, 0);
        if (held) { const u = Math.max(0, Math.min(1, lit * (f.s.length - 1) - j)); if (u > 0) line(low, P1[0], P1[1], P1[0] + (P2[0] - P1[0]) * u, P1[1] + (P2[1] - P1[1]) * u, 14, T.LINE, c, .62, 1.5, 0, 0, .35); }
      }
    });
    // standing streams
    for (const s of S) if (s.stream >= 0 && s.owner >= 0 && view.seeStream(s.owner)) { const a = ip(s), b = ip(S[s.stream]), L = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = (s.r + 26) / L, v = 1 - (S[s.stream].r + 26) / L; if (v > u) line(low, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.x + (b.x - a.x) * v, a.y + (b.y - a.y) * v, 11, T.LINE, colorOf(s.owner), .5, 1.3, 20, 46, 0); }
    for (const g of sim.rings) shape(low, g.x, g.y, g.r + 40, g.r + 40, 1, 0, T.SHOCK, .3, g.own >= 0 ? mix(colorOf(g.own), [1, 1, 1], .4) : [.80, .94, 1], .8 * Math.min(1, (g.max + 40 - g.r) / 90), g.r + RULES.stormSpeed * al, 9);

    // suns
    const bd = B.suns.d; let bi = 0;
    for (const s of S) {
      if (s.gone) continue; const p = ip(s);
      if (s.kind === KIND.COMET) { const L = Math.hypot(s.dx, s.dy) || 1; shape(low, p.x - s.dx / L * 68, p.y - s.dy / L * 68, 110, 46, s.dx / L, s.dy / L, T.COMET, 0, s.by >= 0 ? mix([.9, 1, 1], colorOf(s.by), s.claim / s.need) : [.80, .96, 1], 1); shape(low, p.x, p.y, 40, 40, 1, 0, T.RING, 0, [1, 1, 1], .5, 26, 1.1, 14, .1); pt(p.x, p.y, 26, [.7, .9, 1], .05 * step); continue; }
      if (s.kind === KIND.STORM) { const b = ((sim.tick + al) / BEAT - s.off + s.every) % s.every / s.every, warn = Math.max(0, b * s.every - (s.every - 3)) / 3; shape(low, p.x, p.y, 120, 120, 1, 0, T.STORM, 0, [.74, .91, 1], 1, warn); shape(low, p.x, p.y, s.reach + 20, s.reach + 20, 1, 0, T.RING, 0, [.74, .91, 1], .16 + warn * .25, s.reach, .9, 60, .02); shape(low, p.x, p.y, 60, 60, 1, 0, T.RING, 0, [1, 1, 1], .5, 40, 1.4, b > .02 ? 0 : 1, 0); continue; }
      const lit = s.owner >= 0, want = lit ? colorOf(s.owner) : ASH;
      // nothing on a sun ever jumps: colour, level, damage and fill all glide to their new value
      let z = vis.get(s.i); if (!z) vis.set(s.i, z = { c: want.slice(), lv: s.level, hp: 1, cl: 0, lit: +lit, job: -1, sl: +!!s.sleep });
      const e4 = 1 - Math.exp(-dt * 4.5), e8 = 1 - Math.exp(-dt * 9); for (let k = 0; k < 3; k++) z.c[k] += (want[k] - z.c[k]) * e8; z.lv += (s.level - z.lv) * e4; z.hp += ((lit ? Math.max(0, s.hp / sim.hpOf(s)) : 1) - z.hp) * e8; z.cl += ((lit ? 0 : s.claim / s.need) - z.cl) * e8; z.lit += (+lit - z.lit) * e8; const jw = s.job ? s.job.got / s.job.need : -1; z.job = jw < 0 || z.job < 0 ? jw : z.job + (jw - z.job) * e8;
      const c = z.c; let fl = flash.get(s.i) || 0, gr = grow.get(s.i) || 0; flash.set(s.i, Math.max(0, fl - dt * 2.4)); grow.set(s.i, Math.max(0, gr - dt * 3));
      // suns swell into view as a match opens, and spring when they change hands or grow
      const ia = Math.max(0, Math.min(1, (introT - .15 - Math.hypot(p.x - map.w / 2, p.y - map.h / 2) / 1400) / .75)), spring = v => v >= 1 ? 1 : 1 + 2.4 * Math.pow(v - 1, 3) + 1.4 * Math.pow(v - 1, 2); let pp = pop.has(s.i) ? pop.get(s.i) + dt * 1.7 : 1; if (pp >= 1) pop.delete(s.i); else pop.set(s.i, pp);
      const size = Math.max(.001, spring(ia)) * (pp < 1 ? 1 + .34 * Math.sin(pp * 9.4) * (1 - pp) * (1 - pp) : 1) * (s.fall ? caveIn(s, p, c, al, dt) : 1);
      const pulse = Math.min(1.3, (lit ? beat : 0) + gr), cc = s.by >= 0 ? colorOf(s.by) : ASH;
      bd[bi++] = p.x; bd[bi++] = p.y; bd[bi++] = s.r * size * (1 + pulse * .04 + fl * .08); bd[bi++] = pulse; bd[bi++] = c[0]; bd[bi++] = c[1]; bd[bi++] = c[2]; bd[bi++] = z.lv; bd[bi++] = s.att; bd[bi++] = z.hp > .985 ? 1 : z.hp; bd[bi++] = z.job; bd[bi++] = s.size + ((lit || s.att) && !s.titan ? .1 * (sim.cfg.attune === false ? s.level : s.tier) : 0); bd[bi++] = cc[0]; bd[bi++] = cc[1]; bd[bi++] = cc[2]; bd[bi++] = lit ? 0 : z.cl; bd[bi++] = s.i * .37; bd[bi++] = (s.fig ? 1 : 0) + (s.tide ? 2 : 0) + (z.sl > .01 ? Math.min(.99, z.sl) * .5 : 0); bd[bi++] = lit ? 1 : 0; bd[bi++] = fl; z.sl += (+!!s.sleep - z.sl) * (1 - Math.exp(-dt * 3));
      B.suns.n++;
      if (lit) { pt(p.x, p.y, 74 + s.level * 16, c, (.017 + .006 * s.level) * step * (1 + beat * .5)); if (s.att === ATT.WARD) shape(low, p.x, p.y, sim.wardReach(s) + 8, sim.wardReach(s) + 8, 1, 0, T.RING, 0, c, s.sleep ? .06 : .20, sim.wardReach(s), .8, 70, .01); if (s.att === ATT.BROOD && s.tier > 2) shape(low, p.x, p.y, RULES.nearReach + 8, RULES.nearReach + 8, 1, 0, T.RING, 0, c, .13, RULES.nearReach, .8, 90, -.006); if (s.att === ATT.WARD && s.tier > 2) shape(low, p.x, p.y, sim.wardReach(s) + 8, sim.wardReach(s) + 8, 1, 0, T.RING, 0, c, .16, sim.wardReach(s) * .94, .8, 46, -.03); }
      if (view.goal && view.goal.includes(s.i)) shape(low, p.x, p.y, s.r * 2.5 + 42, s.r * 2.5 + 42, 1, 0, T.CROWN, 0, [1, .96, .86], .85, s.r * 2.5 + 18);
      if (s.titan && lit) { const w = s.every ? Math.max(0, ((sim.tick + al) / BEAT - s.off + s.every) % s.every - (s.every - 3)) / 3 : 0; shape(low, p.x, p.y, s.r * 4.2, s.r * 4.2, Math.cos(time * .12), Math.sin(time * .12), T.RING, 0, c, .5 + w * .5, s.r * 2.42, 2.2, 36, .05); shape(low, p.x, p.y, s.r * 4.2, s.r * 4.2, 1, 0, T.RING, 0, c, .35 + w * .6, s.r * 2.62, 1.1, 0, 0); if (s.every) shape(low, p.x, p.y, s.reach + 20, s.reach + 20, 1, 0, T.RING, 0, c, .10 + w * .3, s.reach, .9, 60, .02); }
      if (s.shield) shape(high, p.x, p.y, 110, 110, 1, 0, T.VEIL, 0, mix(c, [1, 1, 1], .55), Math.min(1, s.shield / 20) * .8, s.r + RULES.veilRadius);
      if (view.sel.has(s.i)) shape(high, p.x, p.y, s.r * 2.6 + 20, s.r * 2.6 + 20, 1, 0, T.RING, 0, [1, 1, 1], .9, s.r * 2.05 + 8, 1.5, 18, .35);
    }
    lift = Math.max(0, lift - dt * .5);
    for (let i = beams.length - 1; i >= 0; i--) { const q = beams[i]; q.t += dt / q.life; if (q.t < 0) continue; if (q.t >= 1) { beams.splice(i, 1); continue; } const R = q.s.r * 9, e = 1 - Math.pow(1 - q.t, 2); shape(B.haze, q.s.x, q.s.y, R, R, Math.cos(q.a + q.t * .3), Math.sin(q.a + q.t * .3), T.BEAMS, q.a, q.col, 1.3, e); }
    for (let i = halo.length - 1; i >= 0; i--) { const q = halo[i]; q.t += dt * 1.6; if (q.t >= 1 || q.s.owner < 0) { halo.splice(i, 1); continue; } const r = q.s.r * (1.25 + 1.5 * (1 - Math.pow(1 - q.t, 2))); shape(low, q.s.x, q.s.y, r + 14, r + 14, 1, 0, T.SHOCK, 0, colorOf(q.s.owner), .24 * (1 - q.t) * (1 - q.t), r, 5); }
    for (let i = shapesNow.length - 1; i >= 0; i--) { const q = shapesNow[i]; q.t -= dt; if (q.t <= 0) { shapesNow.splice(i, 1); continue; } shape(high, q.x, q.y, q.r, q.r, 1, 0, T.GLOW, 0, mix(q.col, [1.3, 1.3, 1.3], q.t * 1.4), q.t * 1.9); }
    // birds
    const flock = view.flock && view.flock.size ? view.flock : null; const calm = Math.min(1, Math.sqrt(1800 / Math.max(1, sim.n))), thin = sim.n > 4000 ? 2 : 1, turn = softTurn ? (odd ^= 1) : odd; const seen = map.fog && view.me >= 0 ? sight(sim, view.me) : null; const size = Math.max(9.5, Math.min(14, 7.2 / cam.s));
    drawBirds(sim, view, al, step * calm * thin, thin === 1 ? -1 : turn, size, flock, seen);
    // orders being given
    if (view.drag) for (const l of view.drag.lines) { line(high, l.x1, l.y1, l.x2, l.y2, 12, T.LINE, view.drag.col, .8, 1.5, 16, 60, 0); }
    if (view.drag && view.drag.tip) { const q = view.drag.tip; shape(high, q.x, q.y, q.r + 30, q.r + 30, 1, 0, T.RING, 0, [1, 1, 1], .95, q.r, 1.8, q.hold > 0 ? 0 : 24, .3); if (q.hold > 0) shape(high, q.x, q.y, q.r + 60, q.r + 60, 1, 0, T.RING, 0, view.drag.col, .9 * q.hold, q.r + 26 * (1 - q.hold) + 8, 2.4, 0, 0); }
    if (view.zone) { const z = view.zone; shape(high, z.x, z.y, z.r + 14, z.r + 14, 1, 0, T.RING, 0, [1, 1, 1], .75, z.r, 1.2, Math.max(12, Math.round(z.r / 7)), .02); shape(low, z.x, z.y, z.r, z.r, 1, 0, T.GLOW, 0, view.colorOf(view.me), .16); }
    if (view.lasso) for (let i = 1; i < view.lasso.length; i++) line(high, view.lasso[i - 1].x, view.lasso[i - 1].y, view.lasso[i].x, view.lasso[i].y, 8, T.LINE, [1, 1, 1], .6, 1.1, 0, 0, 0);
    if (view.aim) shape(high, view.aim.x, view.aim.y, view.aim.r * 1.3, view.aim.r * 1.3, 1, 0, T.AIM, 0, view.aim.col, .95, view.aim.r, .5, 0);
    for (const f of sim.flares) shape(high, f.x, f.y, f.r * 1.3, f.r * 1.3, 1, 0, T.AIM, 0, colorOf(f.p), 1, f.r, 1 - Math.max(0, f.t - al) / RULES.flareDelay, 1);
    // effects
    drawSparks(dt, step);
    for (let i = shocks.length - 1; i >= 0; i--) { const q = shocks[i]; q.t += dt / q.life; if (q.t >= 1) { shocks.splice(i, 1); continue; } const e = 1 - Math.pow(1 - q.t, 3), r = q.now = q.r * e; shape(high, q.x, q.y, r + 30, r + 30, 1, 0, T.SHOCK, q.s, q.col, (1 - q.t) * q.a, r, q.w * (1 - q.t * .6)); }
    for (let i = bolts.length - 1; i >= 0; i--) { const q = bolts[i]; q.t -= dt; if (q.t <= 0) { bolts.splice(i, 1); continue; } line(high, q.x1, q.y1, q.x2, q.y2, 13, T.BOLT, q.col, q.t / .24 * 1.2); }

    // --- dust feedback ---
    if (softTurn) dustSrc ^= 1; const src = dust[dustSrc ^ 1], dst = dust[dustSrc], sw = map.w + MX * 2, sh = map.h + MY * 2; let u; gl.disable(gl.BLEND);
    if (softTurn) {
    onto(dst); gl.useProgram(P.dust.p); u = P.dust.u; bindTex(0, src.t, u.D); bindTex(1, noise, u.N); gl.uniform1f(u.t, time); gl.uniform1f(u.dt, Math.min(.05, softDt)); softDt = 0; gl.uniform2f(u.px, 1 / dustW, 1 / dustH); gl.uniform1f(u.sub, half ? 0 : .002); full();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.point.p); u = P.point.u; gl.uniform2f(u.lo, -MX, -MY); gl.uniform2f(u.sz, sw, sh); gl.uniform1f(u.k, dustW / sw * 2.2);
    gl.bindVertexArray(B.points.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.points.vb); gl.bufferData(gl.ARRAY_BUFFER, B.points.d, gl.STREAM_DRAW, 0, B.points.n * 8); gl.drawArrays(gl.POINTS, 0, B.points.n);
    }

    // --- to the screen ---
    gl.disable(gl.BLEND);
    const ax = 2 * cam.s / W, ay = 2 * cam.s / H, M = cam.rot ? [0, ay, ax, 0] : [ax, 0, 0, -ay], I = cam.rot ? [0, 1 / ax, 1 / ay, 0] : [1 / ax, 0, 0, -1 / ay];
    const use = p => { gl.useProgram(p.p); gl.uniformMatrix2fv(p.u.uM, false, M); gl.uniform2f(p.u.uC, cam.x, cam.y); gl.uniform1f(p.u.t, time); if (p.u.N) bindTex(0, noise, p.u.N); };
    if (softTurn) { onto(haze); gl.useProgram(P.veil.p); u = P.veil.u; bindTex(0, dst.t, u.D); bindTex(1, noise, u.N); gl.uniformMatrix2fv(u.uI, false, I); gl.uniform2f(u.uC, cam.x, cam.y); gl.uniform2f(u.lo, -MX, -MY); gl.uniform2f(u.sz, sw, sh); gl.uniform1f(u.t, time); gl.uniform1f(u.beat, beat); full();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(P.corona); B.suns.draw(); if (B.haze.soft.n) { use(P.soft); B.haze.soft.draw(); } gl.disable(gl.BLEND); }
    if (post) onto(scene); else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); }
    gl.useProgram(P.comp.p); u = P.comp.u; bindTex(0, sky.t, u.S); bindTex(1, haze.t, u.V); gl.uniformMatrix2fv(u.uI, false, I); gl.uniform2f(u.uC, cam.x, cam.y); gl.uniform2f(u.lo, -MX, -MY); gl.uniform2f(u.sz, sw, sh); gl.uniform1f(u.t, time); gl.bindVertexArray(B.grid); gl.drawElements(gl.TRIANGLES, GX * GY * 6, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(P.star); gl.uniform1f(P.star.u.k, cam.s * dpr); bindTex(1, sky.t, P.star.u.S); gl.uniform2f(P.star.u.lo, -MX, -MY); gl.uniform2f(P.star.u.sz, sw, sh); gl.bindVertexArray(B.stars.vao); gl.drawArrays(gl.POINTS, 0, B.stars.n); const layer = q => { if (q.heavy.n) { use(P.heavy); q.heavy.draw(); } if (q.ring.n) { use(P.ring); q.ring.draw(); } if (q.thin.n) { use(P.thin); q.thin.draw(); } }; layer(low); use(P.sun); gl.uniform2f(P.sun.u.dn, cam.rot ? -1 : 0, cam.rot ? 0 : 1); B.suns.draw(softTurn); use(P.bird); gl.uniform1f(P.bird.u.calm, calm); B.birds.draw(); layer(high); gl.bindVertexArray(null);
    if (post) finish(glowTurn);
    { // numbers and emblems stay out of the glow, so they are always crisp
      B.text.n = 0; if (view.emblems !== false) for (const s of S) if ((s.att || s.job && s.job.k) && !s.gone && s.kind === KIND.SUN) badge(s, ip(s), s.owner >= 0 ? mix(colorOf(s.owner), [1, 1, 1], .45) : [.90, .95, .98]); if (view.tally) text(view.tally.x, view.tally.y, 0, view.tally.up, String(view.tally.n), 24, [1, 1, 1]); if (view.labels) for (const s of S) { const l = view.labels[s.i]; if (!l || !l.t) continue; const p = ip(s); text(p.x, p.y, 0, 0, l.t, 17, [1, 1, 1]); if (l.up.length) { let x = -(l.up.length - 1) * 15; for (const v of l.up) { text(p.x, p.y, x, -s.r * cam.s * 1.9 - 12, v[0], 15, colorOf(v[1])); x += 30; } } }
      if (B.text.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.text.p); u = P.text.u; gl.uniformMatrix2fv(u.uM, false, M); gl.uniform2f(u.uC, cam.x, cam.y); gl.uniform2f(u.scr, W, H); bindTex(0, digits, u.S); B.text.draw(); gl.bindVertexArray(null); }
    }
    pace(view.raw, view.covered);
  }
  /** Glow, light bent by shock waves and wells, and the final tone curve. */
  function finish(anew) {
    gl.disable(gl.BLEND); let u, from = scene; if (anew) {
    gl.useProgram(P.down.p); u = P.down.u;
    glow.forEach((g, i) => { onto(g); bindTex(0, from.t, u.S); gl.uniform2f(u.px, (i ? .5 : .25) / g.w, (i ? .5 : .25) / g.h); gl.uniform1f(u.first, i ? 0 : 1); full(); from = g; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.up.p); u = P.up.u;
    for (let i = glow.length - 2; i >= 0; i--) { const g = glow[i], q = glow[i + 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, g.f); gl.viewport(0, 0, g.w, g.h); bindTex(0, q.t, u.S); gl.uniform2f(u.px, .5 / q.w, .5 / q.h); gl.uniform1f(u.g, .78); full(); } }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); 
    const k = cv.width / W, bend = !!(map.wells && map.wells.length) || shocks.some(q => q.bend), pp = bend ? P.post : P.postLite; gl.useProgram(pp.p); u = pp.u; bindTex(0, scene.t, u.S); bindTex(1, glow[0].t, u.G); gl.uniform2f(u.res, cv.width, cv.height); gl.uniform1f(u.t, time % 10); gl.uniform1f(u.lift, lift);
    if (!bend) return full(); const rp = new Float32Array(32), wl = new Float32Array(9); let n = 0;
    for (const q of shocks) if (q.bend && n < 8) { const c = toScreen(q.x, q.y), pw = q.bend * (1 - q.t) * (1 - q.t) * cam.s * k; if (pw > .05) rp.set([c.x * k, cv.height - c.y * k, q.now * cam.s * k, pw], n++ * 4); }
    (map.wells || []).slice(0, 3).forEach((w, i) => { const c = toScreen(w.x, w.y); wl.set([c.x * k, cv.height - c.y * k, 23 * cam.s * k], i * 3); });
    gl.uniform4fv(u['rp[0]'], rp); gl.uniform3fv(u['wl[0]'], wl); full();
  }
  /* Keeping pace with the screen. The game aims for one drawing per screen refresh, whatever the
   * rate. Each rung draws a little less; the last two also give up the glow. If even the bottom rung
   * cannot keep up with a fast screen, it draws every second refresh instead: an even 60 looks
   * better than an uneven 80. Nothing here is for good: a better rung, and the full rate, are tried
   * again now and then, less often each time it does not work out. */
  const RUNGS = [[1, 1], [.86, 1], [.74, 1], [.64, 1], [.58, 0], [.48, 0]], SPAN = 48, SPIKES = 3;
  let glowOn = true, fixed = false, rung = 1, hz = 60, top = 60, every = 1, only60 = false, stale = false, load = 1, odd = 0, onRung = () => { }, ask = () => 0;
  let seen = 0, rest = 0, good = 0, bad = 0, fails = 0, tried = false, halved = false, falls = 0, held = 1; const took = new Float32Array(SPAN);
  /** Forget what was measured, and leave out the next few frames: what just happened makes them slow. */
  function restart(n = 10) { seen = 0; rest = n; }
  /** On a fast phone screen the very finest picture costs a quarter more power and is hard to tell from the next one. */
  const best = () => hz > 100 && window.matchMedia && matchMedia('(pointer:coarse)').matches ? 1 : 0;
  function setRung(r) { rung = Math.max(best(), Math.min(RUNGS.length - 1, r)); quality = RUNGS[rung][0]; glowOn = !!RUNGS[rung][1]; stale = true; restart(); onRung(rung); }
  function setRate(v) { if (v) hz = Math.max(30, Math.min(240, v)); every = (halved || only60) && hz > 100 ? 2 : 1; }
  function pace(raw, easy) {
    if (raw > .25 || raw <= 0) return restart(); if (rest > 0) { rest--; return; } took[seen] = raw; if (++seen < SPAN) return; seen = 0;
    // The few longest frames are left out: one hitch says nothing about what the device can keep up.
    took.sort(); let sum = 0, sq = 0; const n = SPAN - SPIKES; for (let i = 0; i < n; i++) { sum += took[i]; sq += took[i] * took[i]; }
    const avg = sum / n, even = Math.sqrt(Math.max(0, sq / n - avg * avg)) < avg * .1;
    if (avg * hz / every < .88) { setRate(every / avg); top = Math.max(top, hz); }      // the screen is faster than thought
    load = avg * hz / every;
    // Slow, but not our doing: the device runs its screen slower for now, to save power for example. Drawing less would not help.
    if (load > 1.3) { const now = ask(); if (now && now < hz * .9) { setRate(now); load = avg * hz / every; bad = 0; return; } }
    if (fixed || easy) return;      // easy: behind a menu there is less to draw, which says nothing about a match
    if (load > 1.1) {
      good = 0; if (++bad < 2 && !tried) return; bad = 0; if (tried) { fails++; tried = false; }
      if (rung < RUNGS.length - 1) setRung(rung + (load > 1.7 ? 2 : 1)); else if (load > 1.3 && !halved) giveUp(avg, even);
    } else {
      bad = 0; if (load > 1.04) return; tried = false; good++;
      if (top > hz * 1.2) { const now = ask(); if (now > hz * 1.1) { good = 0; return setRate(Math.min(now, top)); } }      // the screen is back at its full rate
      if (halved) { if (good >= 10 << Math.min(6, falls * 2)) { halved = false; good = 0; held = rung; setRate(top); setRung(Math.max(rung, 3)); } }      // the full rate again, starting with a lighter picture
      else if (rung > best() && good >= 20 << Math.min(5, fails)) { good = 0; tried = true; setRung(rung - 1); }
    }
  }
  /** Even the lightest picture is too slow for this screen, so settle for a steady part of its rate. */
  function giveUp(avg, even) { if (hz <= 100 || even && !ask()) { if (!even) return; if (hz > 100) { halved = true; falls++; } setRate(every / avg); } else { halved = true; falls++; setRate(); } setRung(held); held = 1; }
  const auto = () => { fixed = false; halved = false; setRate(); good = bad = fails = falls = 0; held = 1; };
  return { pace, init, resize, setMap, refresh, setPad, thumb, draw, events, toWorld, toScreen, zoomAt, pan, resetCam, cam, COLORS, HEX, COLOR_NAMES, WINGS, SKIES, get size() { return { W, H }; }, get quality() { return quality; }, get every() { return every; }, get hz() { return hz; }, get rung() { return rung; }, get stats() { return `${Math.round(hz / every / Math.max(1, load))} fps of ${Math.round(hz)} Hz${top > hz * 1.2 ? ` (screen can do ${Math.round(top)})` : ''}, ${cv.width} x ${cv.height}${glowOn ? '' : ', no glow'}`; },
    /** q: 1 high, below 1 low, 0 let the game decide. */
    fixQuality(q) { if (!q) { auto(); setRung(rung); } else { fixed = true; halved = false; setRate(); quality = q; glowOn = q > .9; stale = true; } },
    /** What the screen can do, where to start, who to tell when the level changes, and how to ask what the screen does right now (0: nobody knows). */
    setPace(o) { if (o.only60 != null) only60 = o.only60; if (o.onRung) onRung = o.onRung; if (o.ask) ask = o.ask; if (o.hz) halved = false; setRate(o.hz); if (o.hz) top = hz; if (o.rung != null && !fixed) setRung(o.rung); }, restart };
})();
