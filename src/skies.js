/* skies.js - the nine painted backdrops.
 *
 * All nine belong together: the same blue-black night, the same soft clouds and stars, and one
 * large thing to look at, set off to the side. They are painted to stay out of the way:
 *   - the middle, where the suns are, is always the calmest and darkest part,
 *   - brightness and colour are capped, so all six flock colours stand out against any of them,
 *   - nothing in them is a thin line, because lines on a map mean a figure or a route.
 * test/contrast.py measures the second point.
 *
 * A palette is [night, cloud, light]. A sky's number is also its `kind` in the shader below.
 * To add one: a palette and name here, a branch in SHADER, and its name in Voyage.SKIES if
 * Migration should use it.
 */
const Skies = (() => {
  const LIST = [
    { name: 'Far spiral',    pal: [[.018, .034, .052], [.060, .120, .140], [.56, .72, .74]] },
    { name: 'Cinder clouds', pal: [[.026, .028, .044], [.120, .088, .100], [.70, .52, .44]] },
    { name: 'Star river',    pal: [[.016, .030, .056], [.062, .104, .160], [.62, .70, .82]] },
    { name: 'Ringed giant',  pal: [[.022, .030, .050], [.066, .088, .134], [.74, .64, .52]] },
    { name: 'Veil',          pal: [[.016, .034, .050], [.044, .102, .130], [.42, .62, .70]] },
    { name: 'Eclipse',       pal: [[.022, .026, .046], [.086, .078, .138], [.80, .70, .62]] },
    { name: 'Pale moons',    pal: [[.018, .032, .054], [.068, .110, .146], [.66, .74, .80]] },
    { name: 'Broken moon',   pal: [[.026, .028, .046], [.098, .084, .132], [.68, .62, .64]] },
    { name: 'Great wheel',   pal: [[.022, .028, .048], [.070, .082, .134], [.74, .66, .56]] },
  ];

  // Runs once per match into a texture, so it can afford some detail. p is the place on the map in
  // thousands of map units, q the same measured from the middle.
  const SHADER = `in vec2 uv; out vec4 o; uniform sampler2D N; uniform vec3 c0,c1,c2; uniform vec2 size; uniform float seed; uniform int kind;
float h(vec2 p){p=fract(p*vec2(123.34,456.21)+seed*.013);p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n4(vec2 p){return texture(N,p).r*.5+texture(N,p*2.1+.3).g*.27+texture(N,p*4.7+.7).b*.15+texture(N,p*9.+.1).a*.08;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
// cloud that has been stirred twice, so it hangs in folds instead of blobs
float folds(vec2 p){vec2 w=textureLod(N,p*.5,3.).rg-.5, v=textureLod(N,p*.6+w*.35+.2,3.).ba-.5; return textureLod(N,p*.5+w*.22+v*.26,2.).r*.62+textureLod(N,p*1.2+v*.22+.4,2.).g*.26+textureLod(N,p*2.9+w*.2,1.).b*.12;}
vec2 cell(vec2 p,out float e){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;vec2 id=i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=g+vec2(h(i+g),h(i+g+7.7))-f;float d=dot(q,q);if(d<a){b=a;a=d;id=i+g;}else if(d<b)b=d;}e=sqrt(b)-sqrt(a);return id;}
// a soft-edged ball lit from the side: light strength, or -1 outside. g is in radii.
float ball(vec2 g,vec3 sun,float soft){float d=length(g); if(d>=1.) return -1.; vec3 n=vec3(g,sqrt(1.-d*d)); return smoothstep(-soft,.9,dot(n,normalize(sun)));}
// a spiral galaxy seen at a slant. g is in radii.
vec3 spiral(vec2 g,float slant,float tilt,float turns){vec2 k=rot(tilt)*g, u=vec2(k.x,k.y/slant); float r=length(u),a=atan(u.y,u.x),n=textureLod(N,u*.35+seed*.3,2.).r;
  float arm=.5+.5*cos(2.*a-turns*log(r+.05)+(n-.5)*2.2); arm=smoothstep(.25,.95,arm); float disk=exp(-r*2.3)*smoothstep(1.35,.5,r), inner=smoothstep(.06,.26,r); vec3 cool=mix(c2,vec3(.58,.70,.95),.55);
  vec2 e=vec2(k.x,k.y/mix(slant,1.,.35)); float core=exp(-dot(e,e)*60.)+exp(-length(e)*9.)*.35; return cool*disk*mix(1.,.16+1.5*arm*(.5+n),inner)+mix(c2,vec3(1.,.90,.76),.6)*core;}
void main(){
  vec2 p=uv*size/1000., q=p-size/2000., s=vec2(seed*.37,seed*.71);
  float calm=1.-smoothstep(.30,1.05,length(q/vec2(1.05,.72)));      // 1 in the middle of the map, 0 outside it
  float a=folds(p*.62+s), b=folds(p*1.15+s.yx+4.), thick=smoothstep(.30,.74,a), wisp=smoothstep(.44,.78,b)*thick, cover=0.;
  vec3 col=mix(c0*.8,c1,thick*.85); col+=c1*wisp*.55; col*=1.10+.42*n4(p*2.3+s);
  vec2 hero=kind==0?vec2(-.70,-.36):kind==3?vec2(.72,-.38):kind==5?vec2(-.68,-.34):kind==6?vec2(.72,-.33):kind==7?vec2(-.72,-.26):kind==8?vec2(.62,-.34):vec2(9.); col*=1.-.55*exp(-dot(q-hero,q-hero)*5.);      // thinner cloud around the main thing
  if(kind==0){ col+=spiral((q-vec2(-.70,-.36))/.40,.50,-.45,5.4)*.85; }
  else if(kind==1){ // banks of dark dust in the corners, warm where the light catches them
    float d1=folds(p*.75+s+2.)+.30*(abs(q.x)-.55)+.26*(q.y-.1), d2=folds((p+vec2(.05,-.07))*.75+s+2.)+.30*(abs(q.x+.05)-.55)+.26*(q.y-.17); float lamp=exp(-length((q-vec2(.72,-.52))*vec2(.9,1.2))*1.9);
    col+=c2*lamp*.34; float bank=smoothstep(.42,.64,d1), lit=smoothstep(.0,.13,d1-d2)*bank; col=mix(col,c0*.55,bank*.80); col+=c2*lit*(.16+.55*lamp); cover=bank*.9; }
  else if(kind==2){ vec2 r=rot(.42)*q; float y=r.y+.07*sin(r.x*1.9+seed)+(n4(r*.45+s)-.5)*.34, w=.24; float band=exp(-y*y/(w*w)), lane=smoothstep(.44,.70,folds(vec2(r.x*.8,r.y*1.7)+s))*exp(-pow(y/(w*.7),2.));
    col+=(c1*.9+c2*.20*n4(r*1.7+s))*band; col*=1.-lane*.62; float g=0.; for(int k=0;k<3;k++){float z=80.+float(k)*50.; vec2 u=r*z,id=floor(u),f=fract(u)-.5; float n=h(id+float(k)*9.1); g+=step(1.-.42*band,n)*exp(-dot(f,f)*(46.+float(k)*20.))*h(id+2.2);} col+=mix(vec3(1.),c2,.5)*g*.34*(1.-lane*.8); }
  else if(kind==3){ // a giant planet with rings, half out of the picture
    vec2 g=rot(-.38)*(q-vec2(.80,-.42)); float R=.40,d=length(g)/R,z=sqrt(max(0.,1.-d*d)); float lat=g.y/R/(.55+.45*z),bn=n4(vec2(g.x*.5/(.4+z),lat*.14)+s); float bands=.5+.5*sin(lat*9.+bn*6.); float lit=ball(g/R,vec3(-.75,.35,.45),.25); float body=1.-smoothstep(1.-.012/R*.6,1.,d);
    vec3 pc=mix(c1*1.3,c2*.62,bands*.55+bn*.35)*max(0.,lit)+c0*.7; float e=length(g*vec2(1.,4.1))/R, ring=smoothstep(1.28,1.42,e)*smoothstep(2.15,1.95,e)*(1.-.75*exp(-pow((e-1.74)/.05,2.)))*(.55+.45*texture(N,vec2(e*.9,.31)).r); vec3 rc=c2*.40; float front=step(0.,g.y);
    col+=c2*exp(-max(0.,d-1.)*3.2)*.09*(1.-body); float shade=1.-.8*(1.-front)*smoothstep(1.05,.85,abs(g.x/R-.25)); col=mix(col,rc*shade,ring*.7*(1.-front)*(1.-body)); col=mix(col,pc,body); col=mix(col,rc,ring*.7*front); cover=max(body,ring*.8); }
  else if(kind==4){ // soft veils of light hanging from the top edge
    for(int k=0;k<3;k++){ float f=float(k),x=q.x+f*.41; float y0=-.10-f*.16+.10*sin(x*2.1+f*2.4+seed)+(n4(vec2(x*.30+f*.2,.4))-.5)*.5; float up=y0-q.y, fold=.45+.55*n4(vec2(x*1.3+up*.10,f*.23+up*.12)); float I=smoothstep(-.14,.10,up)*exp(-max(0.,up)*2.6)*fold*fold; col+=mix(c2,vec3(.60,.52,.74),smoothstep(.05,.55,up))*I*(.62-.12*f); } }
  else if(kind==5){ // a black sun and its crown
    vec2 g=q-vec2(-.68,-.34); float R=.17,d=length(g),an=atan(g.y,g.x)/6.28318; float st=n4(vec2(cos(an*6.28318),sin(an*6.28318))*.45+s+d*.25); float cor=exp(-max(0.,d-R)*5.2)*(.25+1.5*st*st)+exp(-max(0.,d-R)*20.)*.55; float body=1.-smoothstep(R-.006,R+.002,d); col+=mix(c2,vec3(1.,.9,.8),.3)*cor*.62*(1.-body); col=mix(col,vec3(.006,.007,.012),body); cover=max(body,exp(-max(0.,d-R)*5.)); }
  else if(kind==6){ // a pale moon with two small ones
    vec3 L=vec3(-.80,-.35,.30); vec2 g=(q-vec2(.72,-.33))/.23; float d=length(g),cr=folds(g*.42+s+6.); float l=ball(g,L,.10); float body=1.-smoothstep(.985,1.,d); col+=c2*exp(-max(0.,d-1.)*2.4)*.13*(1.-body); col=mix(col,c0*1.1+c2*.03+c2*max(0.,l)*(.34+.62*cr)*.82,body); cover=body;
    for(int k=0;k<2;k++){ vec2 m=k==0?vec2(.42,-.50):vec2(-.86,.40); float r=k==0?.034:.052; vec2 e=(q-m)/r; float b2=1.-smoothstep(.94,1.,length(e)); col=mix(col,c0*1.1+c2*max(0.,ball(e,L,.1))*.52,b2); cover=max(cover,b2); } }
  else if(kind==7){ // a moon that came apart
    vec2 g=q-vec2(-.76,-.26); float R=.27; vec2 dir=normalize(vec2(1.,-.30)); float off=smoothstep(-.02,.34,dot(g,dir)+.10*(n4(g*1.1+s)-.5)); vec2 g2=g-dir*off*.13; float e; vec2 id=cell(g2*9.+3.,e); vec2 g3=g2-(vec2(h(id),h(id+3.3))-.5)*off*.09; float d=length(g3)/R; float gap=smoothstep(.03,.09+off*.22,e); float body=(1.-smoothstep(.975,1.,d))*mix(1.,gap*step(off*.50,h(id+5.5)),smoothstep(.02,.3,off));
    float l=ball(g3/R,vec3(-.6,-.55,.55),.2), cr=folds(g3*2.2+s); vec3 mc=c0*1.1+c2*max(0.,l)*(.28+.62*cr)*.78; col+=c2*exp(-max(0.,length(g)/R-1.)*2.6)*.09; col=mix(col,mc,body); cover=body;
    for(int k=0;k<2;k++){ float zf=15.+float(k)*11.; vec2 u=q*zf,i=floor(u),f=fract(u)-.5,wc=(i+.5)/zf; float n=h(i+float(k)*21.), far=length((wc-vec2(-.52,-.36))*vec2(1.,1.7)); if(n>.50+far*1.1&&length(wc-vec2(-.76,-.26))>R*.9){ vec2 j=rot(n*6.)*(f-(vec2(h(i+1.),h(i+2.))-.5)*.5)*vec2(1.,1.4); float rr=.08+.17*h(i+8.), rb=smoothstep(rr,rr-.05,length(j)*(1.+.12*sin(atan(j.y,j.x)*3.+n*20.))); col=mix(col,c0+c2*.40*smoothstep(-.6,.8,dot(normalize(f+1e-4),vec2(-.7,-.7))),rb*.9); cover=max(cover,rb); } } }
  else if(kind==8){ col+=spiral((q-vec2(.62,-.34))/.72,.30,.30,5.0)*.85; }
  // calm, muted and never bright: this is what keeps the flocks readable
  float L=dot(col,vec3(.30,.59,.11)); col=mix(vec3(L),col,.86); float lim=mix(.335,.205,calm); col*=mix(2.0,1.8,calm); L=max(1e-4,dot(col,vec3(.30,.59,.11))); col*=lim*(1.-exp(-L/lim))/L;
  for(int k=0;k<3;k++){ float z=k==0?42.:k==1?21.:8.; vec2 u=p*z,id=floor(u),f=fract(u)-.5; float n=h(id+float(k)*17.3); if(n>.60){ vec2 j=(vec2(h(id+3.1),h(id+7.7))-.5)*.7,e=(f-j)/z*1000.; float m=h(id+9.9),r=k==2?1.7:k==1?1.1:.8; m*=m; float br=exp(-dot(e,e)/(r*r))*(.18+1.5*m)+(k==2?exp(-dot(e,e)/42.)*.09:0.); col+=mix(vec3(.80,.90,1.),vec3(1.,.92,.82),h(id+1.3))*br*(k==0?.34:.62)*(1.-.35*calm)*(1.-cover); } }
  o=vec4(col+(h(gl_FragCoord.xy*.017)-.5)/200.,1.-cover);   // alpha: where stars may twinkle
}`;
  return { LIST, SHADER };
})();
