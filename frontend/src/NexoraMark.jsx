import {useFrame} from "@react-three/fiber";
import {useEffect,useMemo,useRef} from "react";
import * as THREE from "three";
import ShieldBrand from "./ShieldBrand";

// Original stencil outlines in a 260 x 64 design grid.
const letters = [
 "M0 0H8L39 38H30L0 1Z M1 10L8 18V38H1Z M31 0H38V28L31 20Z",
 "M47 0H79V6.5H47Z M47 16H76V22H54V32H79V38H47Z",
 "M84 0H93L125 38H116L105 24L93 38H84L100.5 19Z M108 12L117 0H125L112 17Z",
 "M145 0V6.5C136 6.5 134 11 134 19S136 31.5 145 31.5V38C132 38 127 31 127 19S132 0 145 0Z M150 0C163 0 168 7 168 19S163 38 150 38V31.5C159 31.5 161 27 161 19S159 6.5 150 6.5Z",
 "M176 0H198C215 0 216 20 204 23L215 38H206L196 24H187V17.5H198C206 17.5 206 6.5 198 6.5H176Z M176 17.5H183V38H176Z",
 "M234 0H242L260 38H252L248 30H233L236 24H245Z M232 7L236 15L225 38H217Z"
].map(d=>new Path2D(d));

function texture(){
 const canvas=document.createElement("canvas");
 canvas.width=1620;canvas.height=432;
 const c=canvas.getContext("2d");
 c.scale(6,6);c.translate(5,4);
 const silver=c.createLinearGradient(0,0,0,39);
 ["#adbbc4","#e5ecf0","#b4c0c8","#87959f","#ced9df"].forEach((v,i)=>silver.addColorStop(i/4,v));
 for(const path of letters){
  c.save();c.translate(0,1);c.fillStyle="#44525c";c.fill(path);c.restore();
  c.fillStyle=silver;c.fill(path);c.strokeStyle="#effaff99";c.lineWidth=.35;c.stroke(path);
  c.save();c.clip(path);
  for(let i=0;i<6;i++){
   c.fillStyle=i%2?"#ffffff1a":"#26374622";
   c.fill(new Path2D("M"+(i*45-9)+" 0l38 38h17l-38 -38z"));
  }
  c.restore();
 }
 const line=c.createLinearGradient(0,0,260,0);
 line.addColorStop(0,"#bdd4dc00");line.addColorStop(.48,"#d4e8f1");line.addColorStop(.52,"#d4e8f1");line.addColorStop(1,"#bdd4dc00");
 c.fillStyle=line;c.shadowColor="#99d2ed80";c.shadowBlur=24;
 c.fill(new Path2D("M0 57L118 55.7V58.3Z M260 57L142 55.7V58.3Z M130 51L136 57L130 63L124 57Z"));
 c.shadowBlur=0;c.fillStyle="#80949f";c.fill(new Path2D("M130 51V63L124 57Z"));
 const map=new THREE.CanvasTexture(canvas);
 map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
 return map;
}
const vertex=`
 varying vec2 st;
 varying vec3 eye;
 varying vec3 face;
 void main(){
  st=uv;
  vec4 p=modelViewMatrix*vec4(position,1.);
  face=normalize(normalMatrix*normal);
  eye=-p.xyz;
  gl_Position=projectionMatrix*p;
 }`;
const fragment=`
 uniform sampler2D printMap;
 uniform float uTime;
 varying vec2 st;
 varying vec3 eye;
 varying vec3 face;
 float gleam(float d,float width){
   float t=d/width;
   return exp(-t*t);
 }
 void main(){
  vec4 ink=texture2D(printMap,st);
  if(ink.a<.01)discard;
  vec3 r=reflect(-normalize(eye),normalize(face));
  float swing=sin(uTime*.45)*.6;
  float phase=r.y*4.5+r.x*2.4+swing;
  float y=(1.-st.y)*72.;
  float x=st.x;
  float roll=(y-4.)/38.+.12*sin(phase)+.105*(x-.5);
  float facet=clamp(ink.g-.45,-.28,.35);
  float v=.47+.19*cos(roll*6.283-1.1)+facet*.42;
  v+=.32*gleam(roll-.18,.11)+.5*gleam(roll-.91,.085);
  v-=.20*gleam(roll-.59,.062);
  float q=x+.065*roll+.32*r.x+.12*r.y+.32*swing;
  float shine=pow(.5+.5*cos(q*12.-2.3),8.);
  v+=.35*shine+.19*pow(.5+.5*cos(q*12.-2.7),38.);
  vec2 stepUV=vec2(.0041,.0154);
  float edge=1.-min(texture2D(printMap,st+stepUV).a,texture2D(printMap,st-stepUV).a);
  v=mix(v,.90+.10*shine,.66*edge);
  vec3 metal=vec3(.94,.987,1.)*clamp(v,.20,1.)+vec3(.0,.008,.018);
  if(y>48.)metal=ink.rgb*1.16+vec3(.19*shine);
  gl_FragColor=vec4(metal,ink.a);
  #include <colorspace_fragment>
 }`;
function Mark(){
 const map=useMemo(texture,[]);
 const uniforms=useMemo(()=>({printMap:{value:map},uTime:{value:0}}),[map]);
 const mesh=useRef(null);
 useEffect(()=>()=>map.dispose(),[map]);
 useFrame(()=>{
  // Share the shield's light clock, including its reduced-motion behaviour.
  uniforms.uTime.value=mesh.current?.parent?.parent?.material?.uniforms?.uTime?.value??0;
 });
 return <mesh ref={mesh} position={[0,-0.105,0.08]} renderOrder={5}>
  <planeGeometry args={[2.06,2.06*72/270]}/>
  <shaderMaterial uniforms={uniforms} vertexShader={vertex} fragmentShader={fragment}
   transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide}/>
 </mesh>;
}
export default function NexoraMark(props){
 return props.loading||props.verdict ? <ShieldBrand {...props}/> : <Mark/>;
}
