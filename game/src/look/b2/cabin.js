// The pivots are authored beside the parts in art/bell.js. In the far
// silhouette aBell defaults to zero. The post and the roof stay where they are.
export const CABIN = /* glsl */ `
#ifdef CABIN
in vec4 aBell;
uniform vec4 uBell; // shutters, lit panes (in tolls), bell swing, porch

void fittings(mat4 M, inout vec4 wp, inout vec3 N, inout vec3 tone, inout float light) {
  if (aBell.w == 1.) {
    // Each shutter swings out on its own pins. Narrow gaps between
    // adjoining windows leave just enough room for the two open wings.
    float angle = aBell.z * 1.585 * uBell.x;
    float s = sin(angle), c = cos(angle);
    mat2 turn = mat2(c, -s, s, c);
    vec3 p = position;
    p.xz = aBell.xy + turn * (p.xz - aBell.xy);
    N.xz = turn * N.xz;
    wp = M * vec4(p, 1.);
  } else if (aBell.w == 2.) {
    float angle = uBell.z * smoothstep(1.03, 1.88, position.y);
    float s = sin(angle), c = cos(angle);
    mat2 swing = mat2(c, s, -s, c);
    vec3 p = position;
    p.xy = aBell.xy + swing * (p.xy - aBell.xy);
    N.xy = swing * N.xy;
    wp = M * vec4(p, 1.);
  } else if (aBell.w == 3.) {
    // Wren's two stripes stay stitched all the way to the point.
    vec2 post = (M * vec4(aBell.xyz, 1.)).xz;
    vec2 d = position.xz - aBell.xz;
    vec2 cloth = mat2(.99257, .12170, -.12170, .99257) * d;
    float reach = clamp(cloth.x / 1.767, 0., 1.);
    float pull = length(breeze(post));
    float ripple = uBreeze * sin(5.8 * reach - uTime * (3.4 + .22 * uWind.z));
    vec2 along = uWind.xy, across = vec2(-along.y, along.x);
    wp.xz = post + along * cloth.x + across * (cloth.y + reach * (.055 + .47 * pull) * ripple);
    wp.y += M[1].y * reach * (.41 * pull - .18 + .082 * ripple);
    N.xz = vec2(dot(M[0].xz, across), dot(M[2].xz, across)) * sign(N.z);
  } else if (aBell.w == 4.) {
    float lit = smoothstep(aBell.x, aBell.x + .24, uBell.y);
    tone = mix(vec3(.062, .105, .108), tone, lit);
    light = .98 * lit;
  } else if (aBell.w == 5.) {
    light = uBell.w;
  }
}
#endif
`;
