/**
 * トゥーン調の素材。段階的な陰影と、輪郭線。
 */

import * as THREE from "three";

/** 光の当たり具合を「影」と「日なた」の2段に区切る */
let ramp = null;
function toneRamp() {
  if (ramp) return ramp;
  // 横軸は「裏(0) … 真横(0.5) … 正面(1)」
  const steps = [96, 96, 96, 96, 255, 255, 255, 255];
  ramp = new THREE.DataTexture(new Uint8Array(steps), steps.length, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

/**
 * 本体の素材。色は頂点に持たせる。頂点色の a は発光の強さ。
 * 被弾で光らせるので、emissive は1体ごとに持つ。
 */
export function toonMaterial() {
  const mat = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: toneRamp(),
    emissive: 0x000000,
    // 背景の色調補正を通すと色がくすむので、塗ったままの色で出す
    toneMapped: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      // a は不透明度ではないので、色だけ掛ける
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vColor.rgb;")
      .replace(
        "#include <opaque_fragment>",
        `// 光が重なっても白く飛ばないように、塗った色のあたりで頭打ちにする
        outgoingLight = min(outgoingLight, diffuseColor.rgb * 1.06 + emissive);
        // 上のふちに細い光を入れて、背景から浮かせる
        float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        float rim = smoothstep(0.62, 0.7, edge) * smoothstep(0.05, 0.4, normal.y);
        outgoingLight += (diffuseColor.rgb * 0.4 + 0.08) * rim;
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.08 + emissive, vColor.a);
        #include <opaque_fragment>`,
      );
  };
  return mat;
}

/** 輪郭線。少しふくらませた裏面だけを、元の色を濃くして描く。太さは盤の画角（44°）に合わせてある */
export function outlineMaterial(width = 0.0017, shade = 0.16) {
  return new THREE.ShaderMaterial({
    uniforms: { width: { value: width }, shade: { value: shade } },
    side: THREE.BackSide,
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec3 hull;
      uniform float width;
      varying vec3 vInk;
      void main() {
        vInk = color.rgb;
        vec3 objectNormal = hull;
        vec3 transformed = position;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        // 距離に比例させて、遠くのコマでも同じ太さの線に見せる
        mv.xyz += normalize(normalMatrix * objectNormal) * width * -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float shade;
      varying vec3 vInk;
      void main() {
        gl_FragColor = vec4(vInk * shade + vec3(0.012, 0.008, 0.02), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
