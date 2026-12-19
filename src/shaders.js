// Camera-relative matrices keep kilometre-scale geometry stable across the system.
export const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
varying vec3 vNormal, localPos, vEye;
void main(){
  vUv=uv;
  localPos=position;
  vNormal=normalMatrix*normal;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vEye=-mv.xyz;
  gl_Position=projectionMatrix*mv;
  #include <logdepthbuf_vertex>
}`
const common = `
#include <logdepthbuf_pars_fragment>
uniform sampler2D ringMap;
uniform vec3 light, localSun;
varying vec3 vNormal, localPos, vEye;
varying vec2 vUv;
vec4 ring(float r){
  float u=(r-1.11)/1.21;
  vec4 m=texture2D(ringMap,vec2(clamp(u,0.,1.),.5));
  float grain=.038*sin(1802.*u)+.026*sin(713.*u)+.026*sin(317.*u)+.014*sin(4003.*u);
  grain*=1.-smoothstep(.0009,.003,fwidth(u));
  float gap=smoothstep(1.945,1.957,r)*(1.-smoothstep(2.02,2.032,r));
  float a=smoothstep(.04,.88,m.a);
  a*=1.-.78*gap;
  a*=1.-.9*(1.-smoothstep(.001,.004,abs(r-2.214)));
  a=max(a,.58*(1.-smoothstep(.0005,.0025,abs(r-2.32))));
  vec3 color=vec3(1.,.91,.78)*(.11+m.r*1.37+grain);
  return vec4(color,a*step(1.11,r)*step(r,2.322));
}
`
export const planet=common+`
uniform sampler2D surface, night, clouds;
uniform float flatten, radius, sunDistance;
uniform vec4 occluder;
// Apparent overlap of the solar disk with Earth or Moon at a surface point.
float visibleSun(vec3 p){
  vec3 a=localSun*sunDistance-p;
  vec3 b=occluder.xyz-p;
  float r=695700./length(a), s=occluder.w/length(b);
  float d=length(normalize(a)-normalize(b));
  if(d>=r+s)return 1.;
  if(d<=abs(r-s))return max(0.,1.-s*s/(r*r));
  float x=(d*d+r*r-s*s)/(2.*d);
  float area=r*r*acos(clamp(x/r,-1.,1.))+s*s*acos(clamp((d-x)/s,-1.,1.))
    -d*sqrt(max(0.,r*r-x*x));
  return clamp(1.-area/(3.14159265*r*r),0.,1.);
}
uniform vec3 haze;
void main(){
  #include <logdepthbuf_fragment>
  vec3 N=normalize(vNormal), V=normalize(vEye);
  float mu=max(0.,dot(N,V)), nl=dot(N,light);
  vec3 albedo=texture2D(surface,vUv).rgb;
  float day=smoothstep(-.055,.09,nl);
  float diffuse=pow(max(0.,nl),.53);
  float shadow=1.;
  float rim=pow(1.-mu,3.);
  vec3 extra=vec3(0.);
  #ifdef SATURN
    vec3 p=localPos*vec3(1.,flatten,1.);
    float t=-p.y/(localSun.y+1e-8);
    float r=length(p+t*localSun);
    float occlusion=ring(r).a;
    if(t>0.) shadow=1.-.85*occlusion;
    albedo=(albedo-vec3(.69)) * 1.38 + vec3(.72,.685,.642);
    albedo*=vec3(.99,.98,.996);
    albedo=mix(albedo,vec3(dot(albedo,vec3(.3,.6,.1))),.22);
    albedo+=.009*sin(vUv.y*1150.)+.007*sin(vUv.y*730.);
  #endif
  #if defined(EARTH) || defined(MOON)
    shadow=sqrt(visibleSun(localPos*radius*vec3(1.,flatten,1.)));
  #endif
  #ifdef EARTH
    float sea=smoothstep(.015,.14,albedo.b-albedo.r);
    float shine=pow(max(0.,dot(reflect(-light,N),V)),65.);
    float cloud=texture2D(clouds,vUv).r;
    albedo=mix(albedo*vec3(.86,1.,1.09)+sea*shine*.57,vec3(1.),min(1.,cloud*1.33));
    extra+=texture2D(night,vUv).rgb*(1.-smoothstep(-.3,.04,nl))*(1.-cloud*.76);
    extra+=vec3(.13,.43,.96)*pow(1.-mu,4.)*smoothstep(-.21,.32,nl);
  #endif
  vec3 color=albedo*(.041+(.065*day+.93*diffuse)*shadow);
  color+=haze*rim*(.06+.40*day)*shadow;
  color+=extra;
  #ifdef SUN
    color=albedo*vec3(1.18,1.10,.88)*(.72+.37*pow(mu,.35)) + vec3(.10,.035,0.);
  #endif
  gl_FragColor=vec4(color,1.);
}`

export const rings = common+`
void main(){
  #include <logdepthbuf_fragment>
  float r=length(localPos);
  vec4 c=ring(r);
  vec3 p=vec3(localPos.x,0.,-localPos.y);
  vec3 L=normalize(localSun/vec3(1.,.902,1.));
  float d=length(p-min(dot(p,L),0.)*L);
  float lit=smoothstep(.989,1.011,d);
  float facing=dot(normalize(vNormal),normalize(vEye))*localSun.y;
  float gain=mix(.56,1.,smoothstep(-.008,.008,facing));
  c.rgb*=gain*(.068+.932*lit);
  gl_FragColor=c;
}`
export const skyVertex=`
varying vec3 dir;
void main(){
  dir=position;
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=p.xyww;
}`
export const skyFragment=`
uniform sampler2D skyMap;
varying vec3 dir;
void main(){
  vec3 v=normalize(dir);
  vec3 band=normalize(vec3(.33,.34,-.91));
  vec3 center=normalize(vec3(.69,-.72,.0));
  vec3 d=vec3(dot(v,center),dot(v,band),dot(v,cross(center,band)));
  vec2 st=vec2(.5+atan(d.z,d.x)/6.2831853,.5+asin(d.y)/3.14159265);
  vec3 dust=texture2D(skyMap,st).rgb;
  vec3 bg=vec3(.012,.018,.033) + dust * vec3(1.12,1.2,1.35);
  gl_FragColor=vec4(bg,1.);
}`
