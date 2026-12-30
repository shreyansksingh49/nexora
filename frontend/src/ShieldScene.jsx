import ShieldBrand from "./NexoraMark";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

function createShieldGeometry() {
  const shape = new THREE.Shape();

  // Raised centre crown
  shape.moveTo(0, 1.78);

  // Left shoulder
  shape.bezierCurveTo(
    -0.42, 1.49,
    -1.05, 1.31,
    -1.48, 1.25
  );

  // Left wall
  shape.lineTo(-1.46, 0.25);

  // Lower left curve
  shape.bezierCurveTo(
    -1.43, -0.67,
    -0.85, -1.32,
    0, -1.85
  );

  // Lower right curve
  shape.bezierCurveTo(
    0.85, -1.32,
    1.43, -0.67,
    1.46, 0.25
  );

  // Right shoulder
  shape.lineTo(1.48, 1.25);

  shape.bezierCurveTo(
    1.05, 1.31,
    0.42, 1.49,
    0, 1.78
  );

  shape.closePath();

  // Hollow interior
  const hole = new THREE.Path();

  hole.moveTo(0, 1.59);

  hole.bezierCurveTo(
    0.43, 1.34,
    0.98, 1.16,
    1.32, 1.12
  );

  hole.lineTo(1.30, 0.25);

  hole.bezierCurveTo(
    1.27, -0.55,
    0.74, -1.17,
    0, -1.65
  );

  hole.bezierCurveTo(
    -0.74, -1.17,
    -1.27, -0.55,
    -1.30, 0.25
  );

  hole.lineTo(-1.32, 1.12);

  hole.bezierCurveTo(
    -0.98, 1.16,
    -0.43, 1.34,
    0, 1.59
  );

  hole.closePath();

  shape.holes.push(hole);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.105,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 5,
    curveSegments: 48,
    steps: 1,
  });

  const position = geometry.attributes.position;

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);

    const curvature = 0.22 - x * x * 0.105;
    const verticalCurve = Math.sin(y * 1.2) * 0.025;

    position.setZ(
      i,
      z + curvature + verticalCurve
    );
  }

  position.needsUpdate = true;

  geometry.center();
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}


function MetallicShield({ reducedMotion, travel }) {
  const shield = useRef();
  const logo = useRef();
  const material = useRef();

  const geometry = useMemo(createShieldGeometry, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
    }),
    []
  );

  useFrame(({ clock, pointer, camera }, delta) => {
    if (!shield.current) return;
    delta=Math.min(delta,0.08);
    const p = travel.current;
    const free = 1 - THREE.MathUtils.smoothstep(p, 0.18, 0.49);
    const dive = THREE.MathUtils.smoothstep(p, 0.46, 0.85);
    camera.position.z = 6.5 - 7.05 * dive;
    const scale = Math.min(1, camera.aspect * 1.48);
    shield.current.scale.setScalar(scale);
    const mark = 1 - THREE.MathUtils.smoothstep(p, 0.32, 0.53);
    logo.current.visible = mark > 0.002;
    logo.current.scale.setScalar(Math.max(0.001, mark));
    if (reducedMotion) {
      shield.current.rotation.set(0.12,-0.28,0);
      shield.current.position.y = 0;
      return;
    }

    const time = clock.elapsedTime;

    material.current.uniforms.uTime.value = time;

    const yaw = THREE.MathUtils.damp(
      shield.current.rotation.y,
      -0.28 + pointer.x * 0.65 + Math.sin(time * 0.6) * 0.28,
      3,
      delta
    );

    const pitch = THREE.MathUtils.damp(
      shield.current.rotation.x,
      0.12 - pointer.y * 0.35 + Math.cos(time * 0.5) * 0.08,
      3,
      delta
    );

    shield.current.rotation.y = yaw * free;
    shield.current.rotation.x = pitch * free;
    shield.current.rotation.z = free *
      Math.sin(time * 0.4) * 0.055;

    shield.current.position.y = free *
      Math.sin(time * 0.8) * 0.095;
  });

  return (
    <mesh
      ref={shield}
      geometry={geometry}
      rotation={[0.12, -0.28, 0]}
    >
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        side={THREE.DoubleSide}
        vertexShader={`
          varying vec3 vNormal;
          varying vec3 vViewPosition;
          varying vec3 vPosition;

          void main() {
            vec4 mvPosition =
              modelViewMatrix * vec4(position, 1.0);

            vNormal = normalize(normalMatrix * normal);
            vViewPosition = -mvPosition.xyz;
            vPosition = position;

            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          uniform float uTime;

          varying vec3 vNormal;
          varying vec3 vViewPosition;
          varying vec3 vPosition;

          void main() {
            vec3 normal = normalize(vNormal);

            if (!gl_FrontFacing) {
              normal = -normal;
            }

            vec3 viewDir = normalize(vViewPosition);
            vec3 reflectDir = reflect(-viewDir, normal);

            float fresnel = pow(
              1.0 - max(dot(normal, viewDir), 0.0),
              2.8
            );

            float sweep =
              reflectDir.y * 4.5 +
              reflectDir.x * 2.4 +
              sin(uTime * 0.45) * 0.6;

            float band = 0.5 + 0.5 * sin(sweep);

            float highlight = pow(band, 9.0);

            float secondary = pow(
              0.5 + 0.5 *
              cos(reflectDir.x * 7.0 - uTime * 0.35),
              14.0
            );

            vec3 darkMetal = vec3(0.035, 0.045, 0.052);
            vec3 silver = vec3(0.52, 0.57, 0.6);

            vec3 color = mix(
              darkMetal,
              silver,
              band * 0.63
            );

            color += vec3(0.52, 0.55, 0.56) * highlight;
            color += vec3(0.15, 0.18, 0.2) * secondary;
            color += vec3(0.32, 0.36, 0.39) * fresnel;

            gl_FragColor = vec4(color, 1.0);

            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `}
      />
      <group ref={logo}><ShieldBrand /></group>
    </mesh>
  );
}

function FloatingParticles({ reducedMotion }) {
  const ref = useRef();

  const positions = useMemo(() => {
    const data = new Float32Array(1500 * 3);

    for (let i = 0; i < data.length; i += 3) {
      data[i] = (Math.random() - 0.5) * 22;
      data[i + 1] = (Math.random() - 0.5) * 14;
      data[i + 2] = Math.random() * 8 - 6;
    }

    return data;
  }, []);

  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return;

    const t = clock.elapsedTime;

    ref.current.rotation.z = t * 0.012;
    ref.current.position.y = Math.sin(t * 0.25) * 0.2;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>

      <pointsMaterial
        size={0.018}
        color="#ccdadf"
        opacity={0.5}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function EnergyTrail({ index, reducedMotion, compact }) {
  const ref = useRef();

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOffset: { value: index * 1.73 },
    }),
    [index]
  );

  const curve = useMemo(() => {
    const offset = (index - 6) * 0.44;
    const depth = -1.2 - (index % 4) * 0.8;

    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(-12, -6 + offset, depth),
      new THREE.Vector3(-7, -3.8 + offset, depth),
      new THREE.Vector3(-3, -2.1 + offset, depth),
      new THREE.Vector3(
        0,
        offset + Math.sin(index) * 0.35,
        depth
      ),
      new THREE.Vector3(4, 2.4 + offset, depth),
      new THREE.Vector3(9, 5.5 + offset, depth),
      new THREE.Vector3(13, 8 + offset, depth),
    ]);
  }, [index]);

  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return;

    const time = clock.elapsedTime;

    uniforms.uTime.value = time;

    ref.current.position.y =
      Math.sin(time * 0.25 + index) * 0.45;

    ref.current.rotation.z =
      Math.sin(time * 0.16 + index) * 0.08;
  });

  return (
    <group ref={ref}>
      <mesh>
        <tubeGeometry args={[curve, compact ? 96 : 180, 0.006, 6, false]} />

        <shaderMaterial
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={`
            varying vec2 vUv;

            void main() {
              vUv = uv;

              gl_Position =
                projectionMatrix *
                modelViewMatrix *
                vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            uniform float uTime;
            uniform float uOffset;

            varying vec2 vUv;

            void main() {
              float movement = fract(
                vUv.x - uTime * 0.1 + uOffset
              );

              float glow = pow(
                max(0.0, sin(movement * 3.14159)),
                45.0
              );

              vec3 color = vec3(0.72, 0.81, 0.86);

              gl_FragColor = vec4(
                color,
                0.08 + glow * 0.78
              );
            }
          `}
        />
      </mesh>

      <mesh>
        <tubeGeometry args={[curve, compact ? 96 : 180, 0.018, 6, false]} />

        <meshBasicMaterial
          color="#a7c5d5"
          transparent
          opacity={0.025}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

function Scene({ reducedMotion, travel, compact }) {
  const group = useRef();

  useFrame(({ pointer }, delta) => {
    if (!group.current || reducedMotion) return;
    delta=Math.min(delta,0.08);

    group.current.rotation.y = THREE.MathUtils.damp(
      group.current.rotation.y,
      pointer.x * 0.1,
      2,
      delta
    );

    group.current.rotation.x = THREE.MathUtils.damp(
      group.current.rotation.x,
      -pointer.y * 0.08,
      2,
      delta
    );
  });

  return (
    <>
      <group ref={group}>
        <FloatingParticles reducedMotion={reducedMotion} />

        {Array.from({ length: 13 }, (_, index) => (
          <EnergyTrail
            key={index}
            index={index} compact={compact}
            reducedMotion={reducedMotion}
          />
        ))}
      </group>

      <MetallicShield travel={travel} reducedMotion={reducedMotion} />
    </>
  );
}

import { useContext } from "react";
import { Journey } from "./Journey";

// Drive demand rendering only while the scene is visible.
function FrameDriver({paused, quiet, compact}) {
  const invalidate=useThree(state=>state.invalidate);
  useEffect(()=>{
    if(paused)return;
    let frame=0, last=0;
    const interval=1000/(compact ? 30 : 60);
    function tick(now){
      const elapsed=now-last;
      if(elapsed>=interval-.5){
        last=elapsed>2*interval ? now : last+interval;
        invalidate();
      }
      frame=requestAnimationFrame(tick);
    }
    function sync(){
      cancelAnimationFrame(frame);
      if(document.hidden)return;
      invalidate();
      if(!quiet)frame=requestAnimationFrame(tick);
    }
    sync();
    document.addEventListener("visibilitychange",sync);
    return ()=>{cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",sync);};
  },[paused,quiet,compact,invalidate]);
  return null;
}

export default function ShieldScene({ reducedMotion = false }) {
  const state = useContext(Journey);
  const mobile=useMemo(()=>matchMedia("(max-width:768px), (pointer:coarse)"),[]);
  const [small,setSmall]=useState(mobile.matches);
  useEffect(()=>{
    const update=()=>setSmall(mobile.matches);
    mobile.addEventListener("change",update);
    return ()=>mobile.removeEventListener("change",update);
  },[mobile]);
  const limited=navigator.deviceMemory<=4 || navigator.hardwareConcurrency<=4;
  const compact=small || limited;
  const fallback = useRef(0);
  const travel = state?.progress ?? fallback;
  const quiet = state?.quiet ?? reducedMotion;
  return (
    <Canvas
      camera={{
        position: [0, 0, 6.5],
        fov: 46,
      }}
      dpr={[1, limited ? 1 : small ? 1.25 : 1.5]}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: "default",
      }}
      frameloop="demand"
      fallback={<div className="ss-fallback" />}
    >
      <FrameDriver paused={state?.paused} quiet={quiet} compact={compact}/>
      <Scene compact={compact} travel={travel} reducedMotion={quiet} />
    </Canvas>
  );
}
