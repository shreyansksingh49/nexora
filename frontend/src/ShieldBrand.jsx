import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

function MetallicN() {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();

    shape.moveTo(-0.39, -0.45);
    shape.lineTo(-0.39, 0.45);
    shape.lineTo(-0.24, 0.45);
    shape.lineTo(0.23, -0.16);
    shape.lineTo(0.23, 0.45);
    shape.lineTo(0.39, 0.45);
    shape.lineTo(0.39, -0.45);
    shape.lineTo(0.24, -0.45);
    shape.lineTo(-0.23, 0.16);
    shape.lineTo(-0.23, -0.45);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 5,
      curveSegments: 24,
    });

    geo.center();

    return geo;
  }, []);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <mesh geometry={geometry}>
      <shaderMaterial
        toneMapped={false}
        vertexShader={`
          varying vec3 vNormal;
          varying vec3 vPosition;
          varying vec3 vView;

          void main() {
            vNormal = normalize(normalMatrix * normal);
            vPosition = position;

            vec4 mvPosition =
              modelViewMatrix * vec4(position, 1.0);

            vView = normalize(-mvPosition.xyz);

            gl_Position =
              projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          varying vec3 vNormal;
          varying vec3 vPosition;
          varying vec3 vView;

          void main() {
            vec3 n = normalize(vNormal);
            vec3 viewDir = normalize(vView);

            vec3 reflected = reflect(-viewDir, n);

            float band = reflected.x * 0.45
              + reflected.y * 0.35
              + vPosition.y * 0.8
              - vPosition.x * 0.35;

            float light = 0.5 + 0.5 * sin(band * 5.5);

            vec3 darkSteel = vec3(0.13, 0.16, 0.18);
            vec3 silver = vec3(0.72, 0.78, 0.82);

            vec3 color = mix(
              darkSteel,
              silver,
              light
            );

            float edge = pow(
              1.0 - max(dot(n, viewDir), 0.0),
              2.0
            );

            color += edge * vec3(0.32, 0.35, 0.38);

            gl_FragColor = vec4(color, 1.0);

            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}

export default function ShieldBrand({
  brandName = "NEXORA",
  loading = false,
  verdict = null,
}) {
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const monogram = useRef(null);
  const wordmark = useRef(null);

  const riskLabels = {
    HIGH_RISK: "HIGH RISK",
    MEDIUM_RISK: "MEDIUM RISK",
    LOW_RISK: "LOW RISK",
  };

  const text = loading
    ? "ANALYSING"
    : riskLabels[verdict] || brandName;

  const showText = Boolean(
    hovered || expanded || loading || riskLabels[verdict]
  );

  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");

    canvas.width = 1536;
    canvas.height = 512;

    const ctx = canvas.getContext("2d");

    const gradient = ctx.createLinearGradient(
      100, 50, 1350, 460
    );

    gradient.addColorStop(0, "#87949c");
    gradient.addColorStop(0.25, "#d6dfe3");
    gradient.addColorStop(0.45, "#f0f3f5");
    gradient.addColorStop(0.65, "#8c999f");
    gradient.addColorStop(0.85, "#d4dce0");
    gradient.addColorStop(1, "#89969e");

    const colors = {
      HIGH_RISK: "#e77e7e",
      MEDIUM_RISK: "#e5b567",
      LOW_RISK: "#72c9a0",
    };

    ctx.fillStyle = colors[verdict] || gradient;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.font = "500 205px Arial";

    if ("letterSpacing" in ctx) {
      ctx.letterSpacing = "24px";
    }

    ctx.fillText(text, 768, 256, 1420);

    const map = new THREE.CanvasTexture(canvas);

    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    return map;
  }, [text, verdict]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  useFrame((_, delta) => {
    if (!monogram.current || !wordmark.current) return;

    const nScale = THREE.MathUtils.damp(
      monogram.current.scale.x,
      showText ? 0.001 : 1,
      12,
      delta
    );

    const textScale = THREE.MathUtils.damp(
      wordmark.current.scale.x,
      showText ? 1 : 0.001,
      12,
      delta
    );

    monogram.current.scale.setScalar(nScale);
    wordmark.current.scale.setScalar(textScale);

    monogram.current.rotation.y =
      (1 - nScale) * 1.2;

    wordmark.current.material.opacity = textScale;
  });

  return (
    <group position={[0, 0.08, 0.3]}>
      <group ref={monogram}>
        <MetallicN />
      </group>

      <mesh
        ref={wordmark}
        scale={0.001}
        position={[0, 0, 0.12]}
        renderOrder={5}
      >
        <planeGeometry args={[2.25, 0.75]} />

        <meshBasicMaterial
          map={texture}
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh
        position={[0, 0, 0.2]}
        onPointerOver={(event) => {
          event.stopPropagation();

          if (event.nativeEvent?.pointerType === "mouse") {
            setHovered(true);
            setExpanded(false);
          }
        }}
        onPointerOut={() => setHovered(false)}
        onPointerDown={(event) => {
          event.stopPropagation();

          if (event.nativeEvent?.pointerType !== "mouse") {
            setExpanded((previous) => !previous);
          }
        }}
      >
        <planeGeometry args={[2.25, 1.15]} />

        <meshBasicMaterial
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}