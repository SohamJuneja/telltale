/**
 * Colors the flat faces that wear and the cut expose. Each pixel is turned back
 * into a point of the tip, dropped if it is outside the rubber, and colored by
 * its distance to the stick.
 */
export const vertexShader = /* glsl */ `
uniform mat4 uToTip;
varying vec3 vPoint;

void main() {
  vPoint = (uToTip * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const fragmentShader = /* glsl */ `
uniform vec2 uProfile[4]; // outerProfile() in src/shape.ts, as (r, z)
uniform float uBoreR;
uniform float uFloor;
uniform float uRedAt;
uniform float uYellowAt;
uniform vec3 uNormal;     // wear plane
uniform float uLevel;
uniform bool uCut;
uniform bool uFlat;
uniform vec3 uBlack;
uniform vec3 uYellow;
uniform vec3 uRed;
uniform vec3 uStick;
varying vec3 vPoint;

// Same formula as distanceToStick() in src/shape.ts.
float distanceToStick(float r, float z) {
  return length(vec2(max(0.0, r - uBoreR), max(0.0, uFloor - z)));
}

float outerRadius(float z) {
  for (int i = 1; i < 4; i++) {
    vec2 a = uProfile[i - 1];
    vec2 b = uProfile[i];
    if (z <= b.y) return mix(a.x, b.x, (z - a.y) / (b.y - a.y));
  }
  return uBoreR;
}

void main() {
  float r = length(vPoint.xy);
  float z = vPoint.z;
  float d = uFlat ? uFloor - z : distanceToStick(r, z);
  float px = fwidth(d);

  // Height above the wear plane and depth behind the cut. One of them is 0 on
  // each face, so the larger one is the distance to the edge they share.
  float above = dot(vPoint, uNormal) - uLevel;
  float edge = max(above, -vPoint.y);
  float edgePx = fwidth(edge);

  if (above < -0.001) discard;
  if (uCut && vPoint.y > 0.001) discard;
  if (z < 0.0 || r > outerRadius(z)) discard;

  vec3 color = uBlack;
  if (r < uBoreR && z > uFloor) {
    color = uStick;
  } else if (z < uFloor) {
    if (d <= uRedAt) color = uRed;
    else if (d <= uYellowAt) color = uYellow;
    // A thin dark line between layers, so they differ by more than color.
    float line = min(abs(d - uRedAt), abs(d - uYellowAt));
    if (line < 0.8 * px) color = uBlack;
  }
  if (uCut && edge < edgePx) color = uBlack;
  gl_FragColor = vec4(color, 1.0);
}
`;
