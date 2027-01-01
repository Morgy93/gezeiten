(function(){let e=[`lack`,`platzer`,`rostlack`,`ruine`,`rost`,`moder`,`stahl`,`guss`,`riffel`,`platten`,`beton`,`decksholz`,`dielen`,`bohlen`,`eis`,`segeltuch`,`strick`,`drillich`,`leder`,`gummi`],t=Object.entries({STEEL:`stahl`,CHIPS:`platzer`,STAINS:`rostlack`,RUIN:`ruine`}).map(([t,n])=>`const ${t} = ${e.indexOf(n)}u;`).join(`
`)+`
const GROWTH = ${[[`schlieren`,.001],[`naht`,.0045],[`reif`,.013],[`seil`,.016],[`binde`,.012],[`bewuchs`,.014]].findIndex(e=>e[0]===`bewuchs`)}u;
`,n={.../* #__PURE__ */ Object.assign({"./shaders/ao.wgsl":`// Umgebungsverdeckung: Wie viel Himmel sieht ein Punkt zwischen den Dingen, die auf dem Bild sind?
#include "common"
@group(1) @binding(0) var depthTex: texture_depth_2d;
@group(1) @binding(1) var surfTex: texture_2d<f32>;
@group(1) @binding(2) var outTex: texture_storage_2d<rgba16float, write>;

fn halfPixel(id: vec2u) -> vec2i {
	let o = array<vec2i, 4>(vec2i(0, 0), vec2i(1, 1), vec2i(1, 0), vec2i(0, 1));
	return min(vec2i(id) * 2 + o[F.frame % 4u], vec2i(F.size.xy) - 1);
}
fn viewAt(px: vec2i) -> vec3f {
	let z = viewZ(textureLoad(depthTex, px, 0)); let uv = (vec2f(px) + 0.5) * F.size.zw;
	return vec3f((uv.x * 2.0 - 1.0) * F.tanX * z, (1.0 - uv.y * 2.0) * F.tanY * z, -z);
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	if (any(vec2f(id.xy) >= ceil(F.size.xy * 0.5))) { return; }
	let px = halfPixel(id.xy); let depth = textureLoad(depthTex, px, 0);
	if (depth <= 0.0) { textureStore(outTex, id.xy, vec4f(1.0, 1e5, 0.0, 0.0)); return; }
	let p = viewAt(px); let z = -p.z;
	if (z < 0.34) { textureStore(outTex, id.xy, vec4f(1.0, z, 0.0, 0.0)); return; }
	let w = octDecode(textureLoad(surfTex, px, 0).xy);
	let n = vec3f(dot(w, F.camRight), dot(w, F.camUp), -dot(w, F.camFwd));
	let v = normalize(-p);
	let reach = 1.1; let pixels = clamp(reach / (z * F.tanY * 2.0) * F.size.y, 6.0, 220.0);
	let r1 = ign(vec2f(id.xy), F.frame); let r2 = ign(vec2f(id.xy) + 17.3, F.frame + 7u);
	var sum = 0.0;
	const SLICES = 2; const STEPS = 5;
	for (var s = 0; s < SLICES; s++) {
		let phi = PI * (f32(s) + r1) / f32(SLICES); let om = vec2f(cos(phi), sin(phi));
		let dir = vec3f(om, 0.0); let ortho = dir - dot(dir, v) * v; let axis = normalize(cross(ortho, v));
		let pn = n - axis * dot(n, axis); let lp = max(length(pn), 1e-4);
		let g = sign(dot(ortho, pn)) * acos(clamp(dot(pn, v) / lp, -1.0, 1.0));
		var hor = vec2f(-1.0);
		for (var k = 0; k < 2; k++) {
			let sgn = select(1.0, -1.0, k == 1);
			for (var j = 0; j < STEPS; j++) {
				let t = pow((f32(j) + r2) / f32(STEPS), 1.7) * pixels + 1.5;
				let q = px + vec2i(round(vec2f(om.x, -om.y) * t * sgn));
				if (any(q < vec2i(0)) || any(q >= vec2i(F.size.xy))) { break; }
				let d = viewAt(q) - p; let l = length(d);
				if (-d.z - z > 1e4) { continue; }
				let fall = sat(1.0 - (l / reach) * (l / reach));
				hor[k] = max(hor[k], mix(-1.0, dot(d / max(l, 1e-4), v), fall));
			}
		}
		let h0 = g + clamp(-acos(hor.y) - g, -PI * 0.5, PI * 0.5); let h1 = g + clamp(acos(hor.x) - g, -PI * 0.5, PI * 0.5);
		sum += lp * ((cos(g) + 2.0 * h0 * sin(g) - cos(2.0 * h0 - g)) + (cos(g) + 2.0 * h1 * sin(g) - cos(2.0 * h1 - g))) * 0.25;
	}
	textureStore(outTex, id.xy, vec4f(sat(sum / f32(SLICES)), z, 0.0, 0.0));
}
`,"./shaders/ao_blur.wgsl":`#include "common"
@group(1) @binding(0) var src: texture_2d<f32>;
@group(1) @binding(1) var outTex: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	let size = vec2i(textureDimensions(outTex)); let p = vec2i(id.xy); if (any(p >= size)) { return; }
	let c = textureLoad(src, p, 0); var sum = 0.0; var total = 0.0;
	for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
		let s = textureLoad(src, clamp(p + vec2i(x, y), vec2i(0), size - 1), 0);
		let w = exp(-abs(s.y - c.y) / (c.y * 0.02 + 0.01)) * (1.0 - 0.12 * f32(abs(x) + abs(y)));
		sum += s.x * w; total += w;
	} }
	textureStore(outTex, p, vec4f(sum / max(total, 1e-4), c.y, 0.0, 0.0));
}
`,"./shaders/bake.wgsl":`// Backt beim Start die Muster, die es nicht als Foto gibt: Blechnähte mit Nieten, Seil, Rohrdämmung, Bewuchs und Schlieren auf Glas.
// Jede Kachel wiederholt sich nahtlos.

struct Job { layer: u32, size: u32, relief: f32, pad: f32 }
@group(0) @binding(0) var<uniform> J: Job;
@group(0) @binding(1) var tmpOut: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var maskOut: texture_storage_2d<rgba8unorm, write>;

fn h2(p: vec2i) -> vec2f {
	var q = vec2u(u32(p.x) * 1597334677u, u32(p.y) * 3812015801u);
	let n = (q.x ^ q.y);
	return vec2f(f32((n * 1597334677u) >> 8u), f32((n * 3812015801u) >> 8u)) / 16777216.0;
}
fn wrap(p: vec2i, n: vec2i) -> vec2i { return ((p % n) + n) % n; }

/// Weiches Rauschen, das sich nach n Feldern wiederholt.
fn noise(p: vec2f, n: vec2i) -> f32 {
	let i = vec2i(floor(p)); let f = fract(p);
	let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
	let g = array<vec2f, 4>(h2(wrap(i, n)), h2(wrap(i + vec2i(1, 0), n)), h2(wrap(i + vec2i(0, 1), n)), h2(wrap(i + vec2i(1, 1), n)));
	let a = dot(g[0] * 2.0 - 1.0, f); let b = dot(g[1] * 2.0 - 1.0, f - vec2f(1.0, 0.0));
	let c = dot(g[2] * 2.0 - 1.0, f - vec2f(0.0, 1.0)); let d = dot(g[3] * 2.0 - 1.0, f - vec2f(1.0, 1.0));
	return clamp(mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 0.75 + 0.5, 0.0, 1.0);
}
fn fbm(uv: vec2f, n: i32, octaves: i32) -> f32 {
	var s = 0.0; var a = 0.5; var t = 0.0; var k = n;
	for (var i = 0; i < octaves; i++) { s += a * noise(uv * f32(k), vec2i(k)); t += a; a *= 0.5; k *= 2; }
	return s / t;
}
/// Abstand zum nächsten und zweitnächsten Punkt, dazu dessen Zufallszahl.
fn cells(p: vec2f, n: vec2i) -> vec3f {
	let i = vec2i(floor(p)); let f = fract(p);
	var d1 = 9.0; var d2 = 9.0; var id = 0.0;
	for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
		let o = h2(wrap(i + vec2i(x, y), n));
		let d = length(vec2f(f32(x), f32(y)) + o - f);
		if (d < d1) { d2 = d1; d1 = d; id = o.x * 0.7 + o.y * 0.3; } else if (d < d2) { d2 = d; }
	} }
	return vec3f(d1, d2, id);
}
fn line(x: f32, w: f32) -> f32 { let d = abs(fract(x + 0.5) - 0.5); return smoothstep(w, 0.0, d); }
fn dome(p: vec2f, r: f32) -> f32 { let d = length(p) / r; return sqrt(max(0.0, 1.0 - d * d)); }

struct Surf { h: f32, wear: f32, rust: f32, rough: f32, tone: f32 }

fn surface(id: u32, uv: vec2f) -> Surf {
	var s: Surf;
	let big = fbm(uv, 4, 5); let mid = fbm(uv + 0.37, 12, 4); let fine = fbm(uv + 0.71, 48, 3);
	s.wear = clamp(mid * 0.62 + fine * 0.38 + (big - 0.5) * 0.7, 0.0, 1.0);
	s.rust = clamp(fbm(uv + 0.13, 6, 6) * 1.2 - 0.1, 0.0, 1.0);
	s.rough = fbm(uv + 0.53, 9, 4); s.tone = fbm(uv + 0.29, 5, 5); s.h = 0.5;
	switch id {
		case 0u: { // Schlieren auf Glas
			s.h = 0.5 + (fine - 0.5) * 0.1 + (big - 0.5) * 0.25;
		}
		case 1u: { // Wandplatten, 2 m, mit Nähten und Nieten
			let cell = vec2f(uv.x * 2.0, uv.y);
			let seam = max(line(cell.x, 0.012), line(cell.y, 0.006));
			let weld = seam * (0.65 + 0.35 * noise(uv * 128.0, vec2i(128)));
			var riv = 0.0;
			let gx = vec2f((fract(cell.x + 0.5) - 0.5) * 1.0, (fract(uv.y * 20.0) - 0.5) / 10.0);
			// Der Abstand zur Naht ist der halbe Abstand der Nieten, so treffen sich die Reihen an den Ecken in denselben vier Nieten
			riv = max(riv, max(dome(gx - vec2f(0.05, 0.0), 0.0105), dome(gx + vec2f(0.05, 0.0), 0.0105)));
			let gy = vec2f((fract(uv.x * 20.0) - 0.5) / 10.0, (fract(uv.y + 0.5) - 0.5) * 2.0);
			riv = max(riv, max(dome(gy - vec2f(0.0, 0.05), 0.0105), dome(gy + vec2f(0.0, 0.05), 0.0105)));
			// Bleche sind nie ganz eben, beim Schweißen ziehen sie sich zwischen den Spanten ein
			let dent = (fbm(uv, 3, 2) - 0.5) * 0.5;
			s.h = 0.42 + weld * 0.18 + riv * 0.42 + dent * 0.35;
			s.wear = clamp(riv * 0.6 + seam * 0.5, 0.0, 1.0);
			s.rust = clamp(seam * 0.9 + riv * 0.5, 0.0, 1.0);
		}
		case 2u: { // Reif auf Glas
			let c = cells(uv * 90.0, vec2i(90)); let d = cells(uv * 34.0 + mid * 2.0, vec2i(34));
			s.h = clamp(0.25 + big * 0.45 + (1.0 - d.x) * 0.16 + (c.y - c.x) * 0.16, 0.0, 1.0); s.rough = c.z; s.tone = clamp(big * 0.5 + d.z * 0.5, 0.0, 1.0);
			s.wear = clamp(mid * 0.5 + (1.0 - d.x) * 0.25 + big * 0.35, 0.0, 1.0);
		}
		case 3u: { // Seil
			let t = fract(uv.x * 12.0 + uv.y * 6.0); let r = sqrt(max(0.0, 1.0 - pow(t * 2.0 - 1.0, 2.0)));
			s.h = r * 0.8 + (fine - 0.5) * 0.2; s.rust = 1.0 - r; s.tone = clamp(mid * 0.7 + t * 0.3, 0.0, 1.0);
		}
		case 4u: { // umwickelte Rohrdämmung
			let t = fract(uv.x * 10.0 + uv.y * 2.0); let lap = smoothstep(0.0, 0.14, t) * (1.0 - 0.3 * t);
			s.h = lap * 0.5 + (fine - 0.5) * 0.25 + fbm(uv, 10, 4) * 0.35; s.rust = 1.0 - lap; s.tone = clamp(0.4 + mid * 0.5 - (1.0 - lap) * 0.3, 0.0, 1.0);
		}
		default: { // Bewuchs
			let a = cells(uv * 22.0, vec2i(22)); let b = cells(uv * 55.0, vec2i(55)); let on = smoothstep(0.35, 0.6, big);
			let cone = smoothstep(0.55, 0.1, a.x) - smoothstep(0.2, 0.06, a.x) * 0.7;
			s.h = 0.15 + on * cone * 0.7 + (1.0 - b.x) * 0.18; s.wear = on * smoothstep(0.55, 0.3, a.x); s.tone = a.z; s.rust = clamp(mid + on * 0.2, 0.0, 1.0);
		}
	}
	return s;
}
const TAU0 = 6.28318531;

@compute @workgroup_size(8, 8) fn shape(@builtin(global_invocation_id) id: vec3u) {
	if (any(id.xy >= vec2u(J.size))) { return; }
	let s = surface(J.layer, (vec2f(id.xy) + 0.5) / f32(J.size));
	textureStore(tmpOut, id.xy, vec4f(s.h, s.wear, s.rust, 1.0));
	textureStore(maskOut, id.xy, vec4f(s.wear, s.rust, s.rough, s.tone));
}
`,"./shaders/bake_normal.wgsl":`// Zweiter Schritt des Backens: aus Höhen werden Neigung und Vertiefung.
struct Job { layer: u32, size: u32, relief: f32, pad: f32 }
@group(0) @binding(0) var<uniform> J: Job;
@group(0) @binding(1) var tmp: texture_2d<f32>;
@group(0) @binding(2) var shapeOut: texture_storage_2d<rgba8unorm, write>;

fn hAt(p: vec2i) -> f32 { let n = i32(J.size); return textureLoad(tmp, ((p % n) + n) % n, 0).r; }

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	if (any(id.xy >= vec2u(J.size))) { return; }
	let p = vec2i(id.xy); let h = hAt(p);
	// relief ist die Höhe des Musters im Verhältnis zur Kantenlänge der Kachel.
	let k = J.relief * f32(J.size) * 0.125;
	let dx = (hAt(p + vec2i(1, -1)) + 2.0 * hAt(p + vec2i(1, 0)) + hAt(p + vec2i(1, 1)) - hAt(p + vec2i(-1, -1)) - 2.0 * hAt(p + vec2i(-1, 0)) - hAt(p + vec2i(-1, 1))) * k;
	let dy = (hAt(p + vec2i(-1, 1)) + 2.0 * hAt(p + vec2i(0, 1)) + hAt(p + vec2i(1, 1)) - hAt(p + vec2i(-1, -1)) - 2.0 * hAt(p + vec2i(0, -1)) - hAt(p + vec2i(1, -1))) * k;
	let n = normalize(vec3f(-dx, -dy, 1.0));
	var around = 0.0; var total = 0.0;
	for (var r = 1; r <= 4; r++) {
		let s = r * r * max(1, i32(J.size) / 512);
		for (var a = 0; a < 8; a++) {
			let w = 1.0 / f32(r); let t = f32(a) * 0.7853982;
			around += w * hAt(p + vec2i(i32(round(cos(t) * f32(s))), i32(round(sin(t) * f32(s))))); total += w;
		}
	}
	let cavity = clamp(1.0 - max(0.0, around / total - h) * 3.2, 0.0, 1.0);
	textureStore(shapeOut, id.xy, vec4f(n.xy * 0.5 + 0.5, h, cavity));
}
`,"./shaders/bits.wgsl":`// Funken, Rauch, Tropfen, Schnee: Die Karte rechnet sie, und die Zeit des Ortes gilt auch für sie.
struct Bit { p: vec3f, life: f32, v: vec3f, age: f32, color: vec3f, kind: f32, size: f32, drag: f32, weight: f32, bounce: f32 }
// Arten: 0 Funke, 1 Rauch, 2 Tropfen, 3 Staub, 4 Schnee, 5 Luftblase, 6 Splitter
`,"./shaders/bits_draw.wgsl":`#include "forward"
#include "bits"
@group(2) @binding(5) var<storage, read> bits: array<Bit>;
struct Out { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) k: vec4f, @location(3) world: vec3f, @location(4) @interpolate(flat) way: vec3f }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
	var o: Out; let b = bits[i]; o.pos = vec4f(0.0, 0.0, -1.0, 1.0); if (b.life <= 0.0) { return o; }
	let c = vec2f(f32(v & 1u) * 2.0 - 1.0, f32(v >> 1u) * 2.0 - 1.0); let to = b.p - F.camPos; let z = dot(to, F.camFwd); if (z < 0.08) { return o; }
	let t = sat(b.age / b.life); var size = b.size; var a = 1.0; var right = F.camRight; var up = F.camUp;
	let isAir = b.kind > 2.5 && b.kind < 5.5;
	if (b.kind < 0.5 || (b.kind > 1.5 && b.kind < 2.5) || (b.kind > 3.5 && b.kind < 4.5)) {
		// Schnelles zieht einen Strich, auch wenn es gerade steht: wie auf einem Foto.
		let sp = length(b.v); let dir = b.v / max(sp, 1e-4); let side = cross(dir, normalize(to)); let sl = length(side);
		// Je länger der Strich, desto blasser: Es ist dasselbe bisschen Licht
		if (sp > 0.3 && sl > 0.02) { let long = sp * 0.008 / max(size, 1e-4); right = side / sl; up = dir * (1.0 + long); if (b.kind > 0.5) { a = 1.0 / (1.0 + long * 0.22); } }
	}
	if (b.kind < 0.5) { a = (1.0 - t) * (1.0 - t); size *= 0.6 + 0.4 * (1.0 - t); }
	else if (b.kind < 1.5) { a = smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t); }
	// Dicht vor dem Auge wären Flocken, Tropfen und Splitter nur noch weiße Flecken
	if (b.kind < 0.5 || b.kind > 1.5) { a *= smoothstep(0.040, 0.016, size / (z * F.tanY)); }
	if (isAir) {
		let e = length(to) / b.bounce; a *= smoothstep(1.0, 0.7, e) * smoothstep(0.3, 1.5, z);
		if (b.kind < 4.5 && b.kind > 3.5) { a *= 1.0 - F.dryHi.w; }
		if (all(b.p > F.dryLo.xyz) && all(b.p < F.dryHi.xyz)) { return o; }
	}
	// Winziges nicht flimmern lassen, sondern größer und blasser zeichnen.
	let px = size / (z * F.tanY) * F.size.y * 0.5; let least = select(0.75, 1.5, isAir); if (px < least) { let g = px / least; size /= max(g, 1e-3); a *= g * g; }
	// Was schwebt, trägt seine Bewegung ein, mit drei Bildpunkten Saum. Sonst lässt die Zeitglättung sein voriges Bild daneben stehen.
	var grow = 1.0;
	if (isAir && a > 0.12) {
		grow += 6.0 * F.tanY * F.size.w * z / size;
		o.way = vec3f(toUv(F.viewProjStable * vec4f(b.p, 1.0)) - toUv(F.prevViewProjStable * vec4f(b.p - b.v * F.dt * paceAt(b.p), 1.0)), 1.0);
	}
	let p = b.p + (right * c.x + up * c.y) * size * grow; o.pos = F.viewProj * vec4f(p, 1.0); o.q = c * grow; o.world = b.p; o.k = vec4f(b.kind, t, z, size);
	var light = b.color;
	if (b.kind > 0.5) {
		var e = indirect(b.p, -normalize(to), -normalize(to)) / PI * 1.3; let uv = toUv(o.pos); let ci = clusterIndex(uv, z);
		for (var w = 0u; w < 2u; w++) { var m = clusters[ci + w]; while (m != 0u) { let li = firstTrailingBit(m) + w * 32u; m &= m - 1u; let l = lights[li]; let bb = beam(l, b.p); if (lum(bb.color) > 1e-3) { e += bb.color * 0.12 * shadow(l, b.p, vec3f(0.0), 0.0, 1); } } }
		if (isAir) { e *= 1.0 + 2.0 * step(4.5, b.kind); } light = b.color * e;
		for (var j = 0u; j < 4u; j++) { let u = F.bubbles[j]; if (u.at.w > 0.0) { light += b.color * vec3f(0.3, 0.8, 1.0) * smoothstep(0.1, -0.2, distance(b.p, u.at.xyz) - u.at.w) * 0.16; } }
	}
	o.c = vec4f(light, a); return o;
}
struct Seen { @location(0) color: vec4f, @location(1) motion: vec4f }
@fragment fn fs(v: Out) -> Seen {
	let r = length(v.q); var a = 0.0;
	if (v.k.x < 0.5) { a = exp(-r * r * 4.0) * smoothstep(1.0, 0.7, r); }
	else if (v.k.x < 1.5) { let n = textureSampleLevel(noise3d, sWrap, vec3f(v.q * 0.22 + v.world.xz * 0.37, v.k.y * 0.5 + v.world.y), 0.0); a = smoothstep(1.0, 0.1, r + (n.y - 0.45) * 0.9) * 0.42; }
	else if (v.k.x > 4.5 && v.k.x < 5.5) { a = smoothstep(1.0, 0.85, r) * (0.15 + 0.85 * pow(r, 5.0)) + smoothstep(0.3, 0.0, length(v.q - vec2f(-0.35, 0.4))); }
	else { a = smoothstep(1.0, 0.25, r); }
	a *= v.c.a; let gap = sceneZ(v.pos.xy) - v.k.z; if (gap < 0.0) { discard; }
	if (v.k.x > 0.5 && v.k.x < 1.5) { a *= sat(gap / max(v.k.w, 0.05)) * smoothstep(0.1, 0.8, v.k.z); }
	if (a < 0.002 && v.way.z == 0.0) { discard; }
	// Vormultipliziert: Funken geben nur Licht dazu, Rauch verdeckt auch.
	let cover0 = select(a, 0.0, v.k.x < 0.5);
	return Seen(vec4f(v.c.rgb * a, cover0), vec4f(v.way.xy, 0.0, v.way.z));
}
`,"./shaders/bits_move.wgsl":`#include "common"
#include "scene"
#include "bits"
@group(2) @binding(0) var<storage, read_write> bits: array<Bit>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
	if (id.x >= arrayLength(&bits)) { return; }
	var b = bits[id.x]; if (b.life <= 0.0) { return; }
	let dt = F.dt * paceAt(b.p); if (dt <= 0.0) { return; }
	let isAir = b.kind > 2.5 && b.kind < 5.5;
	b.age += dt;
	let n = textureSampleLevel(noise3d, sWrap, b.p * 0.13 + F.time * 0.02, 0.0).xyz - vec3f(0.5, 0.4, 0.5);
	if (isAir) {
		// Was in der Luft schwebt, bleibt in einem Kasten um die Kamera.
		let goal = F.wind.xyz + n * F.wind.w + vec3f(0.0, -b.weight, 0.0);
		b.v += (goal - b.v) * (1.0 - exp(-b.drag * dt)); b.p += b.v * dt;
		let r = b.bounce; let q = b.p - F.camPos; b.p -= step(vec3f(r), q) * 2.0 * r; b.p += step(vec3f(r), -q) * 2.0 * r;
	} else {
		b.v *= exp(-b.drag * dt); b.v.y -= 9.81 * b.weight * dt; if (b.kind > 0.5 && b.kind < 1.5) { b.v += n * 2.2 * dt; b.size += dt * (0.25 + length(b.v) * 0.12); }
		let way = b.v * dt; let l = length(way); var h: Hit;
		if (b.bounce >= 0.0 && l > 1e-5 && trace(b.p, way / l, l + 0.01, false, &h) && !h.inside) {
			b.p += way / l * max(h.t - 0.01, 0.0); let vn = dot(b.v, h.n); b.v = (b.v - h.n * vn * (1.0 + b.bounce)) * vec3f(0.72);
			if (b.kind > 1.5 && b.kind < 2.5) { b.age = b.life; }
			if (dot(b.v, b.v) < 0.05) { b.v = vec3f(0.0); b.weight = 0.0; }
		} else { b.p += way; }
		if (b.age >= b.life) { b.life = 0.0; }
	}
	bits[id.x] = b;
}
`,"./shaders/blast.wgsl":`#include "forward"
// Feuerball in einem Stück: mehrere Ballen, die ineinander aufgehen, und ein Fuß dort, wo es angefangen hat.
// Seine Zeit ist die Zeit des Ortes, in der Blase bleibt er stehen und muss auch dann aus der Nähe bestehen.
struct Blast { at: vec4f, info: vec4f }   // Ursprung, Größe; eigene Zeit, Zufall, Stärke
@group(2) @binding(5) var<storage, read> blasts: array<Blast>;
struct Out { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) k: u32 }

const BALLS = 6;
var<private> balls: array<vec4f, BALLS>;
var<private> R: f32;          // Halbmesser des Ganzen
var<private> mid: vec3f;      // Mitte der Wolke, sie steigt
var<private> foot: vec4f;     // unteres Ende des Fußes und seine Dicke
var<private> seedAt: vec3f;
var<private> age: f32;

fn setup(b: Blast) {
	age = b.info.x;
	let grow = 1.0 - exp(-age * 7.0);
	R = b.at.w * (0.22 + 0.78 * grow + 0.13 * age);
	mid = b.at.xyz + vec3f(0.0, b.at.w * (0.12 + 0.34 * grow + 0.30 * age), 0.0);
	seedAt = vec3f(b.info.y, b.info.y * 2.7, b.info.y * 5.3);
	balls[0] = vec4f(mid + vec3f(0.0, 0.18 * R, 0.0), 0.62 * R);
	for (var i = 1; i < BALLS; i++) {
		let a = b.info.y * 6.28 + f32(i) * 2.4; let h = fract(b.info.y * 7.1 + f32(i) * 0.618);
		balls[i] = vec4f(mid + vec3f(cos(a) * 0.52, mix(-0.28, 0.42, h), sin(a) * 0.52) * R, (0.34 + 0.16 * fract(h * 3.7)) * R);
	}
	foot = vec4f(b.at.xyz - vec3f(0.0, b.at.w * 0.25, 0.0), R * 0.30 * smoothstep(1.5, 0.5, age));
}
fn melt(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

/// Abstand zur glatten Wolke, innen negativ.
fn smoothCloud(p: vec3f) -> f32 {
	var d = length(p - balls[0].xyz) - balls[0].w;
	for (var i = 1; i < BALLS; i++) { d = melt(d, length(p - balls[i].xyz) - balls[i].w, 0.26 * R); }
	let up = mid - foot.xyz; let h = sat(dot(p - foot.xyz, up) / dot(up, up));
	return melt(d, length(p - foot.xyz - up * h) - foot.w * (0.65 + 0.7 * h), 0.3 * R);
}

struct Spot { d: f32, lump: f32 }   // Abstand zur zerklüfteten Wolke, 0 Furche bis 1 Kuppe
/// Ballen wie bei Blumenkohl: große, darauf kleinere, darauf noch kleinere. Sie quellen von innen nach außen.
fn cloud(p: vec3f, fine: bool) -> Spot {
	let base = smoothCloud(p);
	if (base > 0.55 * R) { return Spot(base - 0.3 * R, 1.0); }
	let u = (p - mid) / R; let roll = 0.10 * age;
	let warp = textureSampleLevel(noise3d, sWrap, u * 0.21 + seedAt, 0.0).xzx - 0.5;
	let s = u * (0.50 - roll) + warp * 0.20 + seedAt - vec3f(0.0, roll, 0.0);
	let a = textureSampleLevel(noise3d, sWrap, s, 0.0);
	let c = textureSampleLevel(noise3d, sWrap, s * 2.1 + (a.zxz - 0.5) * 0.10, 0.0);
	var lump = a.y * 0.55 + c.y * 0.30; var rest = 0.15 * 0.5;
	if (fine) { rest = 0.15 * textureSampleLevel(noise3d, sWrap, s * 5.3 + (c.zxz - 0.5) * 0.06, 0.0).w; }
	// Nah an der Linse noch eine Stufe feiner, sonst wirkt der Rauch wie Watte
	let close = sat(1.6 - 0.45 * distance(p, F.camPos));
	if (fine && close > 0.0) { rest += 0.07 * close * (textureSampleLevel(noise3d, sWrap, s * 12.7 + a.xzx * 0.3, 0.0).w - 0.5); }
	lump += rest;
	return Spot(base - (lump - 0.52) * 0.85 * R, sat((lump - 0.30) / 0.42));
}

/// Rauch ist kein Blech: Ein Schatten fällt hinein und verläuft darin. An einem einzigen Punkt abgefragt, stand er mit harter Kante auf der Wolke.
fn dimmed(l: Light, p: vec3f, spin: f32) -> f32 {
	var s = 0.0;
	for (var i = 0; i < 5; i++) {
		let h = f32(i) * 0.4 - 0.8; let a = f32(i) * 2.4 + spin; let r = sqrt(1.0 - h * h);
		s += shadow(l, p + vec3f(cos(a) * r, h, sin(a) * r) * R * mix(0.16, 0.42, fract(f32(i) * 0.618 + spin)), vec3f(0.0), spin, 1);
	}
	return s * 0.2;
}

/// Wie viel Licht kommt durch den Rauch selbst bis hierher? Ohne das leuchten Stellen tief im Inneren wie Löcher in einem Tuch.
fn shaded(p: vec3f, to: vec3f, far: f32, dense: f32) -> f32 {
	var deep = 0.0;
	for (var i = 0; i < 3; i++) { deep += sat(-smoothCloud(p + to * min(R * (0.22 + 0.42 * f32(i)), far)) / (0.35 * R)); }
	return exp(-deep * dense);
}

@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> Out {
	setup(blasts[k]);
	var o: Out; o.pos = cover(mid, R * 1.55, v); o.k = k;
	return o;
}

fn ember(h: f32) -> vec3f { let x = h * h; return vec3f(1.0, 0.20, 0.025) * x * 3.2 + vec3f(1.0, 0.50, 0.13) * x * x * 15.0 + vec3f(1.0, 0.84, 0.58) * x * x * x * x * 46.0; }

@fragment fn fs(v: Out) -> @location(0) vec4f {
	let b = blasts[v.k]; setup(b);
	let uv = v.pos.xy * F.size.zw; let rd = rayPx(v.pos.xy); let oc = F.camPos - mid; let wide = R * 1.55;
	let h = dot(oc, rd); let q = h * h - (dot(oc, oc) - wide * wide); if (q <= 0.0) { discard; }
	let s = sqrt(q); var t = max(-h - s, 0.05); let t1 = min(-h + s, sceneZ(v.pos.xy) / max(dot(rd, F.camFwd), 0.05)); if (t1 <= t) { discard; }

	// Erst dicht und scharf umrissen, später löst sich der Rauch auf
	let loose = smoothstep(0.7, 2.0, age);
	let edge = R * mix(0.035, 0.34, loose); let thick = mix(26.0, 3.2, loose) / R;
	let cool = exp(-age * 1.15); let flash = exp(-age * 9.0); let glow = smoothstep(2.1, 0.9, age);
	var light = vec3f(0.0); var through = 1.0; var skin = vec3f(0.0); var seen = false;
	let grain = ign(v.pos.xy, F.frame); t += 0.05 * R * grain;
	for (var i = 0; i < 56; i++) {
		if (t >= t1) { break; }
		let p = F.camPos + rd * t; let near = cloud(p, true);
		if (near.d > 0.0) { t += max(near.d * 0.62, 0.014 * R); continue; }
		let step = min(R * mix(0.024, 0.06, loose) * (1.0 + 2.0 * (1.0 - through)), t1 - t + 1e-4);
		if (!seen) {
			// Form und Licht einmal dort, wo der Blick auf die Wolke trifft
			seen = true;
			let e = 0.05 * R; let here = cloud(p, false).d;
			let n = normalize(vec3f(cloud(p + vec3f(e, 0.0, 0.0), false).d, cloud(p + vec3f(0.0, e, 0.0), false).d, cloud(p + vec3f(0.0, 0.0, e), false).d) - here + vec3f(0.0, 1e-5, 0.0));
			skin = indirect(mid, n, n) / PI;
			let ci = clusterIndex(uv, dot(p - F.camPos, F.camFwd));
			for (var w = 0u; w < 2u; w++) { var m = clusters[ci + w]; while (m != 0u) { let li = firstTrailingBit(m) + w * 32u; m &= m - 1u; let l = lights[li]; let bb = beam(l, p); 
				let c = bb.color * sat(dot(n, bb.to) * 0.8 + 0.2) / PI * shaded(p, bb.to, bb.dist, mix(1.7, 0.7, loose));
				if (lum(c) > 0.002) { skin += c * dimmed(l, p, grain * TAU); }
			} }
			// Das eigene Feuer scheint von unten und aus der Mitte auf die Ballen
			skin += vec3f(1.0, 0.36, 0.09) * cool * glow * (0.9 - 0.7 * n.y) * 0.5;
		}
		let inside = sat(-near.d / (0.30 * R));
		let low = sat(0.35 - (p.y - mid.y) / R * 0.55);
		let fold = 1.0 - smoothstep(0.12, 0.56, near.lump);
		let heat = sat((fold * 1.05 + inside * 0.55 + low * 0.30 - 0.14) * cool + flash * 1.2) * glow;
		// Dicht vor der Linse ist er dünn, sonst klebte er als Platte davor
		let a = exp(-sat(-near.d / edge) * thick * step * smoothstep(0.1, 1.0, t));
		let soot = vec3f(0.085, 0.072, 0.064) * skin * (0.25 + 0.95 * near.lump);
		light += through * (1.0 - a) * (ember(heat) * b.info.z + soot);
		through *= a; if (through < 0.015) { through = 0.0; break; }
		t += step;
	}
	return vec4f(light, 1.0 - through);
}
`,"./shaders/bloom.wgsl":`// Überstrahlen: in Stufen verkleinern und weich wieder vergrößern.
#include "common"
@group(1) @binding(0) var src: texture_2d<f32>;
@group(1) @binding(1) var add: texture_2d<f32>;
@group(1) @binding(2) var outTex: texture_storage_2d<rgba16float, write>;
fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(src, sClamp, uv, 0.0).rgb; }
@compute @workgroup_size(8, 8) fn down(@builtin(global_invocation_id) id: vec3u) {
	let d = textureDimensions(outTex); if (any(id.xy >= d)) { return; }
	let uv = (vec2f(id.xy) + 0.5) / vec2f(d); let t = 1.0 / vec2f(textureDimensions(src));
	let a = tap(uv + t * vec2f(-2, -2)); let b = tap(uv + t * vec2f(0, -2)); let c = tap(uv + t * vec2f(2, -2)); let e = tap(uv + t * vec2f(-2, 0)); let f = tap(uv); let g = tap(uv + t * vec2f(2, 0));
	let h = tap(uv + t * vec2f(-2, 2)); let i = tap(uv + t * vec2f(0, 2)); let j = tap(uv + t * vec2f(2, 2)); let k = tap(uv + t * vec2f(-1, -1)); let l = tap(uv + t * vec2f(1, -1)); let m = tap(uv + t * vec2f(-1, 1)); let n = tap(uv + t * vec2f(1, 1));
	var r = f * 0.125 + (a + c + h + j) * 0.03125 + (b + e + g + i) * 0.0625 + (k + l + m + n) * 0.125;
	r = min(r, vec3f(60.0)); textureStore(outTex, id.xy, vec4f(r, 1.0));
}
@compute @workgroup_size(8, 8) fn up(@builtin(global_invocation_id) id: vec3u) {
	let d = textureDimensions(outTex); if (any(id.xy >= d)) { return; }
	let uv = (vec2f(id.xy) + 0.5) / vec2f(d); let t = 1.0 / vec2f(textureDimensions(src));
	var r = tap(uv) * 4.0 + (tap(uv + t * vec2f(1, 0)) + tap(uv - t * vec2f(1, 0)) + tap(uv + t * vec2f(0, 1)) + tap(uv - t * vec2f(0, 1))) * 2.0;
	r += tap(uv + t) + tap(uv - t) + tap(uv + t * vec2f(1, -1)) + tap(uv + t * vec2f(-1, 1));
	textureStore(outTex, id.xy, vec4f(mix(textureLoad(add, id.xy, 0).rgb, r / 16.0, 0.62), 1.0));
}
`,"./shaders/bubble.wgsl":`// Die Zeitblase: eine klare Haut, die das Bild am Rand bricht. Innen steht alles, deshalb ist es dort ein wenig kühler und blasser.
#include "forward"
@group(2) @binding(5) var<storage, read> eye: array<f32>;
struct Out { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) k: u32 }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> Out { var o: Out; let b = F.bubbles[k]; o.pos = cover(b.at.xyz, max(b.at.w, 0.01) * 1.04, v); o.k = k; return o; }

/// Feine Fäden auf der Haut, die langsam kriechen.
fn web(n: vec3f, t: f32) -> f32 {
	let a = textureSampleLevel(noise3d, sWrap, n * 0.55 + t * 0.010, 0.0).xy; let b = textureSampleLevel(noise3d, sWrap, n * 1.3 + a.x * 0.4 - t * 0.014, 0.0);
	return pow(1.0 - abs(b.x * 2.0 - 1.0), 26.0) * 0.8 + pow(1.0 - abs(a.x * 2.0 - 1.0), 40.0);
}
/// Löcher in der Haut, die langsam wandern.
fn shreds(p: vec3f) -> f32 { return 1.7 * smoothstep(0.42, 0.60, textureSampleLevel(noise3d, sWrap, p + F.time * 0.012, 0.0).z); }
@fragment fn fs(v: Out) -> @location(0) vec4f {
	let b = F.bubbles[v.k]; let uv = v.pos.xy * F.size.zw; let rd = rayPx(v.pos.xy); let oc = F.camPos - b.at.xyz; let r = b.at.w;
	let cosv = max(dot(rd, F.camFwd), 0.05); let ts = sceneZ(v.pos.xy) / cosv;
	let thaw = b.info.x; let on = b.info.w; let age = b.info.y;
	// Streunende Blasen hat niemand gesetzt: violett und mit zerfetzter Haut, damit man sie nicht für die eigene hält
	let stray = step(on, 0.9);
	let cold = mix(mix(vec3f(0.30, 0.74, 1.0), vec3f(0.48, 0.22, 0.66), stray), vec3f(1.0, 0.50, 0.16), smoothstep(0.0, 0.6, thaw));
	// Wo die Haut etwas berührt, läuft eine dünne Linie darüber
	let hit = F.camPos + rd * ts; let gap = abs(distance(hit, b.at.xyz) - r);
	let ragged = (0.55 + 0.9 * textureSampleLevel(noise3d, sWrap, hit * 0.9 + F.time * 0.03, 0.0).z) * mix(1.0, shreds(hit * 0.3), stray);
	let fine = max(gap, 0.0) / max(ts, 0.6);
	var light = cold * (exp(-fine * 420.0) * 1.15 + exp(-gap * 16.0) * 0.07) * ragged;
	var shift = vec2f(0.0); var dim = 1.0;
	let ring = exp(-pow((age - 0.10) * 9.0, 2.0)) * 1.6;
	let h = dot(oc, rd); let q = h * h - (dot(oc, oc) - r * r);
	// Der Rand ist die hellste Stelle und endet genau am Umriss. Ohne den weichen Übergang über zwei Bildpunkte wird er zur Treppe
	let off = sqrt(max(dot(oc, oc) - h * h, 0.0)); let soft = smoothstep(0.0, 2.2, (r - off) / max(fwidth(off), 1e-5));
	if (q > 0.0) {
		let s = sqrt(q); let t0 = -h - s; let t1 = -h + s;
		let front = t0 > 0.05 && t0 < ts; let back = t1 > 0.0 && t1 < ts;
		if (front) {
			let p = F.camPos + rd * t0; let n = (p - b.at.xyz) / r; let f = 1.0 - abs(dot(n, rd)); let f2 = f * f; let rim = f2 * f2 * f2;
			shift += vec2f(dot(n, F.camRight), -dot(n, F.camUp)) * (0.004 + 0.016 * f2 + 0.05 * rim) * on * soft;
			let tear = smoothstep(0.55 - thaw * 0.4, 0.75, textureSampleLevel(noise3d, sWrap, n * 0.8 + 0.3, 0.0).z) * thaw;
			let skin = mix(1.0, shreds(n * 0.5), stray);
			light += soft * cold * skin * (rim * rim * 1.5 + rim * 0.20 + web(n, F.time) * (0.006 + 0.30 * f2 * f) + tear * (0.03 + 0.5 * f2) + ring * (0.12 + rim));
			dim *= 1.0 - 0.18 * f2 * on * soft;
			// Was sich in der Haut spiegelt, kommt aus dem Raum und nicht aus der Blase
			light += soft * indirect(p, reflect(rd, n), -rd) / PI * (0.02 + 0.4 * rim) * eye[0];
		}
		if (back) { let n = (F.camPos + rd * t1 - b.at.xyz) / r; let f = 1.0 - abs(dot(n, rd)); light += soft * cold * (pow(f, 7.0) * 0.16 + web(n, F.time + 40.0) * 0.10 * f * f * f + ring * 0.1); }
	}
	let suv = clamp(uv + shift, F.size.zw, 1.0 - F.size.zw); var bg = textureSampleLevel(sceneTex, sClamp, suv, 0.0).rgb;
	if (length(shift) > 0.004) { let d = shift * 0.14; bg = vec3f(textureSampleLevel(sceneTex, sClamp, clamp(suv + d, F.size.zw, 1.0 - F.size.zw), 0.0).r, bg.g, textureSampleLevel(sceneTex, sClamp, clamp(suv - d, F.size.zw, 1.0 - F.size.zw), 0.0).b); }
	// Steht das Getroffene in der Blase? Dann ist seine Zeit angehalten
	let still = smoothstep(0.02, -0.12, distance(hit, b.at.xyz) - r) * on * (1.0 - thaw);
	bg = mix(bg, lum(bg) * mix(vec3f(0.80, 1.02, 1.20), vec3f(1.14, 0.86, 1.18), stray), 0.34 * still);
	return vec4f(bg * dim + light * on / eye[0], 1.0);
}
`,"./shaders/cluster.wgsl":`// Das Sichtfeld ist in Klötze geteilt. Jeder Klotz merkt sich als Bitmuster, welche Lampen ihn erreichen.
const CX = 16u; const CY = 9u; const CZ = 24u;
const CNEAR = 0.35; const CFAR = 90.0;

fn clusterSlice(z: f32) -> u32 { return u32(clamp(log(z / CNEAR) / log(CFAR / CNEAR) * f32(CZ), 0.0, f32(CZ) - 1.0)); }
fn clusterIndex(uv: vec2f, z: f32) -> u32 {
	let c = vec2u(clamp(uv, vec2f(0.0), vec2f(0.9999)) * vec2f(f32(CX), f32(CY)));
	return (c.x + c.y * CX + clusterSlice(z) * CX * CY) * 2u;
}
`,"./shaders/common.wgsl":`// Was jeder Shader kennt: Kamera, Blasen, Zeitzonen, Rauschen.

const PI = 3.14159265;
const TAU = 6.28318531;

struct Bubble {
	at: vec4f,     // Mitte, Radius
	info: vec4f,   // Tauen 0..1, Alter, Art (0 Echolot, 1 zieht von allein), Stärke
}

// Ein Bereich, in dem eine andere Zeit gilt. ha und hb sind die Maße in dem Augenblick, als die Blase gesetzt wurde.
struct Zone {
	a: vec4f,      // Quader: kleinste Ecke. Kugel: Mitte, Radius
	b: vec4f,      // Quader: größte Ecke. w: wie zerfranst der Rand ist
	ha: vec4f,
	hb: vec4f,
	info: vec4f,   // Form (0 Quader, 1 Kugel), Zeit, Breite des Übergangs, Leuchten
}

struct Frame {
	viewProj: mat4x4f,
	viewProjStable: mat4x4f,
	prevViewProjStable: mat4x4f,
	invViewProj: mat4x4f,
	camPos: vec3f, time: f32,
	prevCamPos: vec3f, dt: f32,
	camRight: vec3f, tanX: f32,
	camUp: vec3f, tanY: f32,
	camFwd: vec3f, near: f32,
	jitter: vec4f,
	size: vec4f,
	outSize: vec4f,
	frame: u32, lightCount: u32, zoneCount: u32, flags: u32,
	fog: vec4f,
	fogColor: vec4f,
	sky: vec4f,        // Himmel (Zeit), Helligkeit, Blitz, Schaukeln
	probe: vec4f,      // kleinste Zelle, Abstand
	probeDims: vec4u,  // Anzahl je Achse, Strahlen je Sonde
	probeSpin: vec4f,
	exposure: vec4f,   // Belichtung, Helligkeitsreserve des Bildschirms, Bildrauschen, Helligkeit als Hochzahl
	hand: vec4f,       // Werkzeug in der Hand: Verhältnis der Öffnungswinkel, Verkürzung. z: wie weit der Sturmhimmel da ist, w: Dunst in der Weite
	rt: vec4u,         // erster Knoten der beweglichen Körper, deren Anzahl, Merkmale
	wind: vec4f,
	bubbles: array<Bubble, 4>,
	zones: array<Zone, 8>,
	dryLo: vec4f,      // überdachter Raum ohne Schnee
	dryHi: vec4f,      // w: wie weit der Morgen da ist
}

@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var sWrap: sampler;
@group(0) @binding(2) var sClamp: sampler;
@group(0) @binding(3) var sShadow: sampler_comparison;
@group(0) @binding(4) var noise3d: texture_3d<f32>;

fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.0), vec3f(1.0)); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }

// --- Zufall ---

fn pcg(v: u32) -> u32 {
	let s = v * 747796405u + 2891336453u;
	let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
	return (w >> 22u) ^ w;
}
var<private> seed: u32;
fn seedWith(a: u32, b: u32, c: u32) { seed = pcg(a ^ pcg(b ^ pcg(c))); }
fn rnd() -> f32 { seed = pcg(seed); return f32(seed >> 8u) / 16777216.0; }
fn rnd2() -> vec2f { let a = rnd(); return vec2f(a, rnd()); }

fn hash31(p: vec3f) -> f32 {
	var q = fract(p * 0.1031);
	q += dot(q, q.zyx + 31.32);
	return fract((q.x + q.y) * q.z);
}
fn hash21(p: vec2f) -> f32 {
	var q = fract(vec3f(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}

/// Gleichmäßiges Muster je Bildpunkt, das sich mit jedem Bild verschiebt.
fn ign(pixel: vec2f, frame: u32) -> f32 {
	let p = pixel + 5.588238 * f32(frame % 64u);
	return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}

// --- Richtungen ---

fn octEncode(n: vec3f) -> vec2f {
	let p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
	let s = select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0));
	return select((1.0 - abs(p.yx)) * s, p, n.z >= 0.0);
}
fn octDecode(e: vec2f) -> vec3f {
	var n = vec3f(e, 1.0 - abs(e.x) - abs(e.y));
	let t = max(-n.z, 0.0);
	n.x += select(t, -t, n.x >= 0.0);
	n.y += select(t, -t, n.y >= 0.0);
	return normalize(n);
}
fn basis(n: vec3f) -> mat3x3f {
	let s = select(-1.0, 1.0, n.z >= 0.0);
	let a = -1.0 / (s + n.z);
	let b = n.x * n.y * a;
	return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n);
}
fn qRot(q: vec4f, v: vec3f) -> vec3f {
	let t = 2.0 * cross(q.xyz, v);
	return v + q.w * t + cross(q.xyz, t);
}

// --- Kamera ---

/// Abstand in Blickrichtung aus der umgekehrten Tiefe.
fn viewZ(depth: f32) -> f32 { return F.near / max(depth, 1e-7); }
fn worldAt(uv: vec2f, depth: f32) -> vec3f {
	let h = F.invViewProj * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, depth, 1.0);
	return h.xyz / h.w;
}
fn rayDir(uv: vec2f) -> vec3f {
	let p = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
	return normalize(F.camFwd + F.camRight * p.x * F.tanX + F.camUp * p.y * F.tanY);
}
/// Blickrichtung durch einen Bildpunkt, um denselben Bruchteil verrückt wie alles Gezeichnete. Nur so glättet die Zeitglättung auch Gerechnetes.
fn rayPx(pos: vec2f) -> vec3f { return rayDir((pos - F.jitter.xy) * F.size.zw); }
fn toUv(clip: vec4f) -> vec2f { return vec2f(clip.x / clip.w * 0.5 + 0.5, 0.5 - clip.y / clip.w * 0.5); }

// --- Blasen ---

/// Abstand zur nächsten Blase, negativ innen.
fn bubbleDist(p: vec3f) -> f32 {
	var d = 1e9;
	for (var i = 0u; i < 4u; i++) {
		let b = F.bubbles[i];
		if (b.at.w > 0.0) { d = min(d, distance(p, b.at.xyz) - b.at.w); }
	}
	return d;
}
/// Tempo der Zeit an diesem Ort, 0 steht, 1 ist normal.
fn paceAt(p: vec3f) -> f32 {
	var pace = 1.0;
	for (var i = 0u; i < 4u; i++) {
		let b = F.bubbles[i];
		if (b.at.w > 0.0 && distance(p, b.at.xyz) < b.at.w) { pace = min(pace, b.info.x * b.info.x); }
	}
	return pace;
}
fn isHeld(p: vec3f) -> bool {
	let b = F.bubbles[0];
	return b.at.w > 0.0 && distance(p, b.at.xyz) < b.at.w;
}

// --- Zeitzonen ---

struct Era {
	w: vec4f,      // Anteil von Werft, Dienst, Eis, Tiefe
	edge: f32,     // Leuchten an der Grenze
}

fn zoneDist(z: Zone, p: vec3f, held: bool) -> f32 {
	let a = select(z.a, z.ha, held);
	let b = select(z.b, z.hb, held);
	if (z.info.x > 0.5) { return distance(p, a.xyz) - a.w; }
	let q = max(a.xyz - p, p - b.xyz);
	return max(q.x, max(q.y, q.z));
}

/// Welche Zeit gilt hier? fray verschiebt den Rand, damit er ausfranst.
fn eraAt(p: vec3f, base: u32, fray: f32) -> Era {
	var e: Era;
	e.w = vec4f(0.0);
	e.w[base] = 1.0;
	e.edge = 0.0;
	if (F.zoneCount == 0u) { return e; }
	let held = isHeld(p);
	for (var i = 0u; i < F.zoneCount; i++) {
		let z = F.zones[i];
		let d = zoneDist(z, p, held) + (fray - 0.5) * z.b.w;
		let k = smoothstep(z.info.z, -z.info.z, d);
		e.w *= 1.0 - k;
		e.w[u32(z.info.y)] += k;
		// Liegt eine spätere Zone darüber, ist vom Rand der früheren nichts mehr zu sehen
		e.edge *= 1.0 - k;
		if (!held) { e.edge = max(e.edge, z.info.w * exp(-abs(d) * 11.0)); }
	}
	return e;
}
`,"./shaders/cull.wgsl":`#include "common"
#include "scene"
#include "cluster"
@group(2) @binding(0) var<storage, read_write> clusters: array<u32>;

@compute @workgroup_size(4, 3, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
	let ratio = CFAR / CNEAR;
	let z0 = select(CNEAR * pow(ratio, f32(id.z) / f32(CZ)), 0.0, id.z == 0u);
	let z1 = select(CNEAR * pow(ratio, f32(id.z + 1u) / f32(CZ)), 1e4, id.z == CZ - 1u);
	let a = vec2f(f32(id.x), f32(id.y)) / vec2f(f32(CX), f32(CY)); let b = vec2f(f32(id.x + 1u), f32(id.y + 1u)) / vec2f(f32(CX), f32(CY));
	let lo = vec2f(a.x * 2.0 - 1.0, 1.0 - b.y * 2.0) * vec2f(F.tanX, F.tanY); let hi = vec2f(b.x * 2.0 - 1.0, 1.0 - a.y * 2.0) * vec2f(F.tanX, F.tanY);
	let mn = vec3f(min(lo * z0, lo * z1), z0); let mx = vec3f(max(hi * z0, hi * z1), z1);
	var bits = vec2u(0u);
	for (var i = 0u; i < min(F.lightCount, 64u); i++) {
		let l = lights[i]; if (l.layer < -1) { continue; }
		var hit = l.sun > 0.5;
		if (!hit) {
			let r = l.at - F.camPos; let c = vec3f(dot(r, F.camRight), dot(r, F.camUp), dot(r, F.camFwd));
			let q = clamp(c, mn, mx) - c; let reach = l.reach + length(l.axis);
			hit = dot(q, q) < reach * reach;
			if (hit && l.cosOuter > 0.0) {
				// Kegel gegen die Kugel um den Klotz
				let m = (mn + mx) * 0.5; let rad = length(mx - mn) * 0.5; let v = m - c;
				let d = vec3f(dot(l.dir, F.camRight), dot(l.dir, F.camUp), dot(l.dir, F.camFwd));
				let along = dot(v, d); let s = sqrt(1.0 - l.cosOuter * l.cosOuter);
				let side = l.cosOuter * sqrt(max(dot(v, v) - along * along, 0.0)) - along * s;
				hit = side < rad && along > -rad;
			}
		}
		if (hit) { bits[i >> 5u] |= 1u << (i & 31u); }
	}
	let k = (id.x + id.y * CX + id.z * CX * CY) * 2u;
	clusters[k] = bits.x; clusters[k + 1u] = bits.y;
}
`,"./shaders/eye.wgsl":`// Passt die Helligkeit an, so wie sich Augen gewöhnen.
#include "common"
@group(1) @binding(0) var src: texture_2d<f32>;
@group(1) @binding(1) var<storage, read_write> eye: array<f32>;
@compute @workgroup_size(1) fn main() {
	let d = vec2i(textureDimensions(src)); var sum = 0.0; var total = 0.0;
	for (var y = 0; y < 12; y++) { for (var x = 0; x < 20; x++) {
		let uv = (vec2f(f32(x), f32(y)) + 0.5) / vec2f(20.0, 12.0); let c = textureLoad(src, vec2i(uv * vec2f(d)), 0).rgb;
		let w = 1.0 - 0.75 * sat(length((uv - 0.5) * vec2f(1.7, 1.5)));
		sum += log2(max(lum(c), 0.0008)) * w; total += w;
	} }
	let mean = exp2(sum / total); let goal = clamp(F.exposure.x * 0.21 / pow(max(mean, 0.001), 0.60), 0.4, 9.0);
	let speed = select(1.5, 3.2, goal < eye[0]); let now = eye[0];
	eye[0] = select(now + (goal - now) * (1.0 - exp(-speed * F.dt)), goal, now <= 0.0 || (F.flags & 1u) != 0u);
}
`,"./shaders/final.wgsl":`// Letzter Schritt: Schärfe, Überstrahlen, Farben, Körnung.
#include "common"
struct Look { tint: vec4f, lift: vec4f, fade: vec4f, more: vec4f, cold: vec4f }   // Tönung+Kontrast, Schatten+Sättigung, Blende, Schaden/Verzerrung/Vignette/HDR, Reif
@group(1) @binding(0) var src: texture_2d<f32>;
@group(1) @binding(1) var bloomTex: texture_2d<f32>;
@group(1) @binding(2) var<storage, read> eye: array<f32>;
@group(1) @binding(3) var<uniform> L: Look;

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }

fn agx(c: vec3f) -> vec3f {
	let a = mat3x3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
	let b = mat3x3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
	let v = clamp(log2(max(a * c, vec3f(1e-10))), vec3f(-12.47393), vec3f(4.026069)); let x = (v + 12.47393) / 16.5; let x2 = x * x; let x4 = x2 * x2;
	var r = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
	// Kräftiger als die Grundeinstellung
	r = pow(max(r, vec3f(0.0)), vec3f(L.tint.w)); let g = lum(r); r = g + (r - g) * L.lift.w;
	return sat3(b * r);
}
fn rimOf(p: vec2f, wide: f32) -> f32 { let q = abs(vec2f(p.x / wide, p.y)) * 2.0; return 1.0 - pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25); }
// Eine Eisblume: ein Stiel entlang x, zu beiden Seiten Äste im Winkel von 60 Grad und daran kurze Nadeln
fn flower(q: vec2f, len: f32, size: f32) -> f32 {
	let y = abs(q.y); let u = q.x - y * 0.577; let t = u / len;
	if (q.x < 0.0 || q.x > len || t < 0.0) { return 0.0; }
	let stem = smoothstep(0.0110, 0.0020, y * (0.6 + q.x / len) / size);
	let reach = len * 0.50 * sat(t * 5.0) * (1.0 - t); let every = size * 0.052;
	let f = (fract(u / every + select(0.0, 0.5, q.y < 0.0)) - 0.5) * every * 0.866; let ends = smoothstep(reach, reach * 0.6, y);
	let twig = smoothstep(0.0068, 0.0010, abs(f) / size) * ends;
	let gap = size * 0.021; let needle = (fract((y * 1.155 - abs(f) * 0.577) / gap) - 0.5) * gap; let hair = smoothstep(0.0042, 0.0006, abs(needle) / size) * smoothstep(0.0215, 0.0070, abs(f) / size) * ends;
	return max(stem, max(twig * 0.75, hair * 0.55)) * (1.0 - 0.45 * q.x / len);
}
fn bed(p: vec2f, size: f32, wide: f32, grow: f32, salt: f32) -> f32 {
	var best = 0.0; let home = floor(p / size);
	for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
		let cell = home + vec2f(f32(i), f32(j)); let r = vec3f(hash21(cell + salt), hash21(cell * 1.7 + salt + 3.1), hash21(cell * 2.3 + salt + 7.7));
		let root = (cell + 0.2 + 0.6 * r.xy) * size; let ripe = sat((grow - rimOf(root, wide)) * 5.0 + r.z * 0.2); if (ripe <= 0.02) { continue; }
		// Sie wachsen nach innen, jede etwas anders geneigt und leicht gebogen
		let a = atan2(-root.y, -root.x) + (r.z - 0.5) * 2.4; let d = p - root; var q = vec2f(d.x * cos(a) + d.y * sin(a), d.y * cos(a) - d.x * sin(a)); q.y += (r.x - 0.5) * 3.4 * q.x * q.x / size;
		best = max(best, flower(q, size * (0.75 + 0.7 * r.y) * ripe, size) * (0.35 + 0.65 * r.y * r.y));
	} }
	return best;
}
// Eisblumen, die vom Rand hereinwachsen. xy: Versatz, z: helle Nadeln, w: Deckung
fn rime(uv: vec2f, k: f32) -> vec4f {
	let wide = F.outSize.x * F.outSize.w; let p = (uv - 0.5) * vec2f(wide, 1.0); let edge = rimOf(p, wide);
	let big = textureSampleLevel(noise3d, sWrap, vec3f(p * 0.55, 0.13), 0.0); let mid1 = textureSampleLevel(noise3d, sWrap, vec3f(p * 1.9, 0.67), 0.0); let fine = textureSampleLevel(noise3d, sWrap, vec3f(p * 6.3, 0.27), 0.0);
	// Die Kante franst auch dann aus, wenn erst wenig da ist, sonst sähe man eine Maske
	let s = sqrt(k); let grow = k * 0.62; let line = edge - ((big.x - 0.5) * 0.36 + (mid1.y - 0.5) * 0.40 + (fine.x - 0.5) * 0.18) * s;
	let tips = smoothstep(grow * 1.35 + 0.10 * s, grow * 0.4 - 0.02 * s, line); if (tips <= 0.0) { return vec4f(0.0); }
	let cover = smoothstep(grow + 0.05 * s, grow * 0.1 - 0.10 * s, line);
	let crystal = max(bed(p, 0.25, wide, grow * 1.15, 1.0), max(bed(p + 0.11, 0.13, wide, grow * 1.1, 5.0) * 0.85, bed(p + 0.37, 0.07, wide, grow * 0.9, 9.0) * 0.7));
	return vec4f((fine.xy - 0.5) * 0.007 * tips, crystal * tips, cover * (0.62 + 0.28 * fine.y + 0.20 * crystal));
}
fn soft(c: vec3f) -> vec3f { let k = eye[0]; return c * k / (1.0 + lum(c) * k); }
fn hard(c: vec3f) -> vec3f { return c / max(1.0 - lum(c), 0.004); }

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
	var uv = pos.xy * F.outSize.zw; let mid = uv - 0.5; let r2 = dot(mid, mid);
	// Wo Zeit zerrt, verzieht sich das Bild zum Rand hin.
	let pull = L.more.y; let w = textureSampleLevel(noise3d, sWrap, vec3f(uv * 1.7, F.time * 0.35), 0.0).xz - 0.5;
	uv += w * pull * r2 * 0.09 - mid * pull * r2 * 0.10;
	var ice = vec4f(0.0); if (L.cold.x > 0.004) { ice = rime(uv, L.cold.x); uv += ice.xy; }
	let px = uv * F.outSize.xy; let p = vec2i(clamp(px, vec2f(1.0), F.outSize.xy - 2.0));
	let split = (0.0010 + pull * 0.012 + L.more.x * 0.006) * r2 * 2.0;
	var c: vec3f;
	if (pull > 0.01 || L.more.x > 0.02) {
		c = vec3f(textureSampleLevel(src, sClamp, uv - mid * split, 0.0).r, textureSampleLevel(src, sClamp, uv, 0.0).g, textureSampleLevel(src, sClamp, uv + mid * split, 0.0).b); c = soft(c);
	} else {
		c = soft(textureLoad(src, p, 0).rgb);
		let a = soft(textureLoad(src, p + vec2i(0, -1), 0).rgb); let b = soft(textureLoad(src, p + vec2i(-1, 0), 0).rgb); let d = soft(textureLoad(src, p + vec2i(1, 0), 0).rgb); let e = soft(textureLoad(src, p + vec2i(0, 1), 0).rgb);
		let mn = min(c, min(min(a, b), min(d, e))); let mx = max(c, max(max(a, b), max(d, e)));
		let amp = sqrt(sat3(min(mn, 1.0 - mx) / max(mx, vec3f(1e-4)))); let k = -amp * L.more.w;
		c = sat3((c + (a + b + d + e) * k) / (1.0 + 4.0 * k));
	}
	c = hard(c);
	let glow = textureSampleLevel(bloomTex, sClamp, uv, 0.0).rgb * eye[0];
	c = mix(c, glow, 0.055) + max(glow - 0.9, vec3f(0.0)) * 0.035;
	// Der Reif streut, was dahinter leuchtet
	c = mix(c, (glow * 0.85 + 0.035) * vec3f(0.74, 0.92, 1.10), ice.w * 0.86) + ice.z * (lum(glow) * 0.9 + 0.07) * vec3f(0.66, 0.88, 1.05);
	c *= L.tint.rgb;
	// Verletzt: Die Farben weichen, zum Rand hin wird es dunkel und rot
	let hurt = L.more.x; let edge = smoothstep(0.06, 0.46, r2);
	c = mix(c, vec3f(lum(c)) * vec3f(1.06, 0.96, 0.94), min(1.0, hurt * (0.62 + 0.4 * edge)));
	c = mix(c, c * vec3f(0.62, 0.06, 0.05) + vec3f(0.030, 0.002, 0.001) / eye[0], edge * min(1.0, hurt * 1.35));
	c *= 1.0 - r2 * L.more.z;
	let bright = lum(c);
	var o = agx(c);
	o = o + L.lift.rgb * (1.0 - o) * (1.0 - o);
	o = pow(max(o, vec3f(0.0)), vec3f(F.exposure.w));
	let grain = (hash21(pos.xy + fract(F.time) * 917.0) - 0.5) * F.exposure.z;
	o += grain * (0.35 + 0.65 * (1.0 - lum(o)));
	o = mix(o, L.fade.rgb, L.fade.a);
	if (F.exposure.y > 1.0) {
		// Helle Stellen dürfen auf passenden Bildschirmen heller leuchten als Weiß.
		let lin = pow(max(o, vec3f(0.0)), vec3f(2.2)) * (1.0 + (F.exposure.y - 1.0) * smoothstep(1.2, 14.0, bright) * (1.0 - L.fade.a));
		o = select(1.055 * pow(lin, vec3f(1.0 / 2.4)) - 0.055, lin * 12.92, lin < vec3f(0.0031308));
	} else { o += (hash21(pos.yx + 3.1) - 0.5) / 255.0; }
	return vec4f(o, 1.0);
}
`,"./shaders/forward.wgsl":`// Gemeinsames für Durchsichtiges: Blase, Scheiben, Feuer, Funken.
#include "common"
#include "scene"
#include "cluster"
@group(2) @binding(0) var<storage, read> clusters: array<u32>;
@group(2) @binding(1) var sceneTex: texture_2d<f32>;
@group(2) @binding(2) var depthTex: texture_depth_2d;
@group(2) @binding(3) var hazeTex: texture_3d<f32>;
@group(2) @binding(4) var masks: texture_2d_array<f32>;

fn hazeAt(uv: vec2f, z: f32) -> vec4f { return textureSampleLevel(hazeTex, sClamp, vec3f(uv, sat(log(max(z, 0.2) / 0.2) / log(F.fogColor.w / 0.2))), 0.0); }
fn sceneZ(px: vec2f) -> f32 { return viewZ(textureLoad(depthTex, vec2i(px), 0)); }

/// Rechteck auf dem Bild, das eine Kugel sicher umschließt.
fn cover(at: vec3f, r: f32, i: u32) -> vec4f {
	let corner = vec2f(f32(i & 1u) * 2.0 - 1.0, f32(i >> 1u) * 2.0 - 1.0);
	let v = at - F.camPos; let d = length(v);
	if (d < r * 1.15) { return vec4f(corner, 0.5, 1.0); }
	let f = v / d; let side = normalize(cross(f, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(f.y) > 0.95))); let top = cross(side, f);
	let wide = r * d / sqrt(d * d - r * r); let p = at + (side * corner.x + top * corner.y) * wide * 1.05;
	var c = F.viewProj * vec4f(p, 1.0);
	if (c.w < F.near) { return vec4f(corner, 0.5, 1.0); }
	c.z = c.w * 0.5; return c;
}
`,"./shaders/gbuffer.wgsl":`#include "common"
#include "instance"
#include "photos"

@group(1) @binding(0) var<storage, read> instances: array<Instance>;
@group(1) @binding(1) var<storage, read> visible: array<u32>;
@group(1) @binding(2) var<storage, read> materials: array<Material>;
@group(1) @binding(3) var shapes: texture_2d_array<f32>;   // Neigung, Höhe, Vertiefung
@group(1) @binding(4) var masks: texture_2d_array<f32>;    // Abrieb, Rost, Rauheit, Farbton
@group(1) @binding(5) var photoColour: texture_2d_array<f32>;  // Farbe als Wurzel, Maske
@group(1) @binding(6) var photoRelief: texture_2d_array<f32>;  // Neigung, Rauheit, Vertiefung
@group(1) @binding(7) var<storage, read> eye: array<f32>;      // Belichtung des letzten Bildes
@group(1) @binding(8) var skinColour: texture_2d_array<f32>;   // Modelle: Farbe als Wurzel, Metall
@group(1) @binding(9) var skinRelief: texture_2d_array<f32>;   // Modelle: Neigung, Rauheit, Vertiefung

override CUT: bool = false;
/// Was dieser Shader an Kälte können muss: 0 nichts, 1 Reif, 2 auch Eis und Schnee.
/// Auch ungenutzte Teile machen ihn auf jedem Bildpunkt langsamer, deshalb gibt es ihn in drei Fassungen.
override COLD: u32 = 2u;

struct In {
	@location(0) pos: vec3f,
	@location(1) nor: vec4f,
	@location(2) uv: vec2f,
	@location(3) col: vec4f,
	@builtin(instance_index) index: u32,
}
struct Out {
	@invariant @builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) col: vec3f,
	@location(4) now: vec3f,
	@location(5) before: vec3f,
	@location(6) @interpolate(flat) id: vec2u,
	@location(7) local: vec3f,
}

@vertex fn vs(v: In) -> Out {
	let id = visible[v.index];
	let it = instances[id];
	var w = place(it.m0, it.m1, it.m2, v.pos);
	var n = turn(it.m0, it.m1, it.m2, v.nor.xyz);
	var old = place(it.p0, it.p1, it.p2, v.pos);
	let flags = it.info.x >> 8u;
	if ((flags & HAS_BEND) != 0u) {
		// Gelenk: Zwischen zwei Gliedern geht die Fläche weich über.
		let o = instances[id + 1u]; let k = v.nor.w;
		w = mix(w, place(o.m0, o.m1, o.m2, v.pos), k);
		n = mix(n, turn(o.m0, o.m1, o.m2, v.nor.xyz), k);
		old = mix(old, place(o.p0, o.p1, o.p2, v.pos), k);
	}
	var o: Out;
	o.local = v.pos;
	if ((flags & IS_HAND) != 0u) {
		// Werkzeuge liegen im Raum der Kamera und rücken zur Linse hin, damit sie nie in Wänden stecken.
		let s = F.hand.y;
		let here = (F.camRight * w.x * F.hand.x + F.camUp * w.y * F.hand.x - F.camFwd * w.z) * s;
		let there = (F.camRight * old.x * F.hand.x + F.camUp * old.y * F.hand.x - F.camFwd * old.z) * s;
		w = F.camPos + here;
		n = F.camRight * n.x + F.camUp * n.y - F.camFwd * n.z;
		o.clip = F.viewProj * vec4f(w, 1.0);
		o.now = (F.viewProjStable * vec4f(w, 1.0)).xyw;
		o.before = (F.viewProjStable * vec4f(F.camPos + there, 1.0)).xyw;
	} else {
		o.clip = F.viewProj * vec4f(w, 1.0);
		o.now = (F.viewProjStable * vec4f(w, 1.0)).xyw;
		o.before = (F.prevViewProjStable * vec4f(old, 1.0)).xyw;
	}
	o.world = w;
	o.normal = n;
	o.uv = v.uv;
	o.col = v.col.xyz;
	let own = it.info.x & 255u;
	let part = u32(v.col.w * 255.0 + 0.5);
	o.id = vec2u(id, select(own, part - 1u, part > 0u));
	return o;
}

/// Eine Richtung, aus der Fotos und Muster auf die Fläche fallen. Glatte Kästen brauchen nur eine, runde Dinge bis zu drei.
struct Side { uv: vec2f, dx: vec2f, dy: vec2f, t: vec3f, b: vec3f, w: f32 }
var<private> sides: array<Side, 3>;
var<private> sideCount: u32;

struct Photo { c: vec3f, mask: f32, d: vec3f, rough: f32, cav: f32 }

/// Zwei Ausschnitte desselben Fotos und wie weit der zweite den ersten schon ablöst.
var<private> variedA = vec2f(0.0);
var<private> variedB = vec2f(0.0);
var<private> variedK = 0.0;

fn photo(layer: u32, tile: f32, shift: vec2f) -> Photo {
	var o: Photo;
	for (var i = 0u; i < sideCount; i++) {
		let v = sides[i];
		let uv = v.uv * tile + shift;
		var a: vec4f; var b: vec4f;
		if (variedK < 1.0) {
			a = textureSampleGrad(photoColour, sWrap, uv + variedA, layer, v.dx * tile, v.dy * tile);
			b = textureSampleGrad(photoRelief, sWrap, uv + variedA, layer, v.dx * tile, v.dy * tile);
		}
		if (variedK > 0.0) {
			a = mix(a, textureSampleGrad(photoColour, sWrap, uv + variedB, layer, v.dx * tile, v.dy * tile), variedK);
			b = mix(b, textureSampleGrad(photoRelief, sWrap, uv + variedB, layer, v.dx * tile, v.dy * tile), variedK);
		}
		let s = b.xy * 2.0 - 1.0;
		o.c += a.rgb * a.rgb * v.w; o.mask += a.a * v.w; o.rough += b.z * v.w; o.cav += b.w * v.w;
		o.d += (v.t * s.x + v.b * s.y) * v.w;
	}
	return o;
}
/// Nur Farbe und Maske, für das, was flach auf dem Lack liegt.
fn tone(layer: u32, tile: f32, shift: vec2f) -> vec4f {
	var o = vec4f(0.0);
	for (var i = 0u; i < sideCount; i++) {
		let v = sides[i];
		let uv = v.uv * tile + shift;
		var a: vec4f;
		if (variedK < 1.0) { a = textureSampleGrad(photoColour, sWrap, uv + variedA, layer, v.dx * tile, v.dy * tile); }
		if (variedK > 0.0) { a = mix(a, textureSampleGrad(photoColour, sWrap, uv + variedB, layer, v.dx * tile, v.dy * tile), variedK); }
		o += vec4f(a.rgb * a.rgb, a.a) * v.w;
	}
	return o;
}

/// Bild eines Modells. Liegt fest auf ihm, deshalb reicht eine Richtung. In mask steht, wie metallisch es ist.
fn skin(layer: u32) -> Photo {
	let v = sides[0];
	let a = textureSampleGrad(skinColour, sWrap, v.uv, layer, v.dx, v.dy);
	let b = textureSampleGrad(skinRelief, sWrap, v.uv, layer, v.dx, v.dy);
	let s = b.xy * 2.0 - 1.0;
	return Photo(a.rgb * a.rgb * 0.5, a.a, v.t * s.x + v.b * s.y, b.z, b.w);
}

struct Pattern { d: vec3f, cav: f32, mask: vec4f }

fn baked(layer: u32, tile: f32) -> Pattern {
	var o: Pattern;
	for (var i = 0u; i < sideCount; i++) {
		let v = sides[i];
		let a = textureSampleGrad(shapes, sWrap, v.uv * tile, layer, v.dx * tile, v.dy * tile);
		let s = a.xy * 2.0 - 1.0;
		o.d += (v.t * s.x + v.b * s.y) * v.w; o.cav += a.w * v.w;
		o.mask += textureSampleGrad(masks, sWrap, v.uv * tile, layer, v.dx * tile, v.dy * tile) * v.w;
	}
	return o;
}

/// Frischer Schnee: fast weiß, körnig, mit flachen Rippen vom Wind. Gibt Farbe und Rauheit, n bekommt die Körnung.
fn fresh(p: vec3f, geo: vec3f, n: ptr<function, vec3f>) -> vec4f {
	let far = distance(p, F.camPos);
	let near = 1.0 / (1.0 + far * 0.35);
	let wind = textureSampleLevel(noise3d, sWrap, p * vec3f(0.55, 0.8, 0.22), 0.0).xyz - 0.5;
	let lump = textureSampleLevel(noise3d, sWrap, p * 1.9, 0.0).xyz - 0.5;
	let grain = textureSampleLevel(noise3d, sWrap, p * 9.0, 0.0).xyz - 0.5;
	// Feine Rippen quer zum Wind, in Flecken, dazwischen ist die Fläche glatt gefegt
	let phase = p.z * 26.0 + p.x * 5.0 + wind.x * 34.0 + lump.x * 5.0;
	let ribs = smoothstep(0.02, 0.16, wind.z + lump.y * 0.3) * smoothstep(0.6, 0.9, geo.y) / (1.0 + far * far * 0.012);
	*n = normalize(geo + wind * 0.34 + lump * 0.26 + grain * 0.42 * near + vec3f(0.19, 0.0, 1.0) * (cos(phase) + 0.35 * cos(phase * 2.0 + 0.9)) * 0.085 * ribs);
	let c = mix(vec3f(0.70, 0.78, 0.86), vec3f(0.86, 0.90, 0.93), sat(0.5 + wind.y * 0.9 + lump.x * 0.9)) * (1.0 + grain.x * 0.22 * near);
	// Einzelne Kristalle stehen wie kleine Spiegel. Ihr Raster wächst mit dem Abstand, damit jeder etwa einen Bildpunkt groß bleibt
	let size = exp2(ceil(log2(max(far, 0.7) * 0.0022))); let cell = floor(p / size);
	if (far < 45.0 && hash31(cell) > 0.90) {
		// Nur wer das Licht von Mond oder Sonne gerade ins Auge wirft, blitzt auf
		let light = select(normalize(vec3f(-0.72, 0.13, 0.69)), normalize(vec3f(0.35, 0.42, -0.84)), F.sky.x > 1.5 && F.sky.x < 2.5);
		let half = normalize(light + (F.camPos - p) / max(far, 1e-3));
		let facet = normalize(geo + (vec3f(hash31(cell + 5.3), hash31(cell + 9.1), hash31(cell + 2.7)) - 0.5) * 2.4);
		if (dot(facet, half) > 0.975) { *n = half; return vec4f(c, 0.22); }
	}
	return vec4f(c, 0.74 + grain.z * 0.2 * near);
}

/// Blick ins Eis: Ein paar Schritte hinein, vorbei an trüben Zonen, Luftblasen und Bruchflächen, die wirklich in der Tiefe liegen.
fn intoIce(p: vec3f, n: vec3f, jitter: f32) -> vec3f {
	let dir = refract(normalize(p - F.camPos), n, 0.763);
	var seen = vec3f(0.0); var left = vec3f(1.0); var t = 0.012 + 0.03 * jitter;
	for (var i = 0; i < 6; i++) {
		let q = p + dir * t;
		let a = textureSampleLevel(noise3d, sWrap, q * vec3f(0.42, 0.30, 0.42), 0.0);
		let b = textureSampleLevel(noise3d, sWrap, q * 1.7 + a.xyz * 0.25, 0.0);
		let step = 0.018 * exp2(f32(i) * 0.95);
		// Bruchflächen sind dünne, fast ebene Häute, an denen das Licht hängen bleibt. Sie enden irgendwo im Eis
		let sheets = vec3f(dot(q, vec3f(0.83, 0.28, 0.48)), dot(q, vec3f(-0.36, 0.42, 0.83)), dot(q, vec3f(0.30, 0.90, -0.31))) * vec3f(1.15, 1.45, 0.8) + (a.xzx - 0.5) * vec3f(0.5, 0.35, 0.3);
		let gap = abs(fract(sheets) - 0.5) / vec3f(1.15, 1.45, 0.8);
		let there = smoothstep(vec3f(0.50, 0.48, 0.52), vec3f(0.60, 0.58, 0.62), vec3f(b.x, a.y, a.x * 0.5 + b.z * 0.5));
		let crack = dot(smoothstep(vec3f(0.011), vec3f(0.002), gap) * there, vec3f(1.0, 0.8, 0.9));
		let milk = smoothstep(0.44, 0.66, a.x * 0.8 + b.x * 0.2);
		let fizz = smoothstep(0.74, 0.84, textureSampleLevel(noise3d, sWrap, q * 7.0, 0.0).z) * smoothstep(0.40, 0.7, a.w);
		let k = sat(milk * step * 3.4 + crack * 0.5 + fizz * 0.3);
		seen += left * k * vec3f(0.60, 0.80, 0.86);
		left *= (1.0 - k) * exp(-vec3f(7.5, 2.2, 1.5) * step);
		t += step;
	}
	return seen + left * vec3f(0.012, 0.085, 0.115);
}

fn streak0(p: vec3f) -> f32 { return textureSampleLevel(noise3d, sWrap, vec3f(p.x * 0.9, p.y * 0.05, p.z * 0.9), 0.0).z; }

/// Richtungen des Gegenstands im Raum, für alles, was sein Muster mitnimmt.
fn axis(it: Instance, flags: u32, moves: bool, v: vec3f) -> vec3f {
	if (!moves) { return v; }
	let a = normalize(turn(it.m0, it.m1, it.m2, v));
	if ((flags & IS_HAND) != 0u) { return F.camRight * a.x + F.camUp * a.y - F.camFwd * a.z; }
	return a;
}

struct Target {
	@location(0) base: vec4f,
	@location(1) surf: vec4f,
	@location(2) motion: vec2f,
}

/// Gehört dieser Punkt in eine andere Zeit, oder ist er schon aufgelöst?
fn isGone(it: Instance, p: vec3f, era: vec4f, fray: vec4f) -> bool {
	if (((it.info.x >> 8u) & HAS_ERA) != 0u) {
		let allowed = vec4f(vec4u(it.info.z, it.info.z >> 1u, it.info.z >> 2u, it.info.z >> 3u) & vec4u(1u));
		if (dot(era, allowed) < 0.35 + 0.3 * fray.z) { return true; }
	}
	return it.more.w > 0.0 && fray.z * 0.7 + hash31(floor(p * 60.0)) * 0.3 < it.more.w;
}
fn eraHere(it: Instance, p: vec3f, fray: vec4f) -> Era {
	if (((it.info.x >> 8u) & IS_HAND) != 0u) { return Era(vec4f(0.0, 1.0, 0.0, 0.0), 0.0); }
	return eraAt(p, (it.info.z >> 4u) & 3u, fray.x * 0.6 + fray.z * 0.4);
}

/// Erster Durchgang für alles mit Löchern: nur die Tiefe. Danach wird jeder Bildpunkt nur noch einmal ausgemalt.
@fragment fn holes(v: Out) {
	let it = instances[v.id.x];
	let fray = textureSampleLevel(noise3d, sWrap, v.world * 0.23, 0.0);
	if (isGone(it, v.world, eraHere(it, v.world, fray).w, fray)) { discard; }
}

@fragment fn fs(v: Out, @builtin(front_facing) front: bool) -> Target {
	let it = instances[v.id.x];
	let m = materials[v.id.y];
	let flags = it.info.x >> 8u;
	let isHand = (flags & IS_HAND) != 0u;
	var n = normalize(v.normal) * select(-1.0, 1.0, front);
	let geo = n;
	let p = v.world;
	let px = dpdx(p); let py = dpdy(p); let lx = dpdx(v.local); let ly = dpdy(v.local); let ux = dpdx(v.uv); let uy = dpdy(v.uv);
	let fray = textureSampleLevel(noise3d, sWrap, p * 0.23, 0.0);
	let era = eraHere(it, p, fray);
	// Auch hier noch einmal: Zwei Fassungen desselben Dings können genau ineinander stehen
	if (CUT && isGone(it, p, era.w, fray)) { discard; }

	// Aus welchen Richtungen fallen die Fotos darauf?
	let isFine = (m.flags & IS_FINE) != 0u;
	let moves = (flags & (IS_HAND | HAS_BEND | IS_MOVING)) != 0u || isFine;
	let seed = vec2f(f32((it.info.z >> 16u) & 255u), f32(it.info.z >> 24u)) / 256.0;
	if ((m.flags & TRIPLANAR) != 0u) {
		let q = select(p, v.local, moves); let dx = select(px, lx, moves); let dy = select(py, ly, moves);
		var k = geo;
		if (moves) {
			let g = select(geo, vec3f(dot(geo, F.camRight), dot(geo, F.camUp), -dot(geo, F.camFwd)), isHand);
			k = normalize(vec3f(it.m0.x, it.m0.y, it.m0.z) * g.x + vec3f(it.m1.x, it.m1.y, it.m1.z) * g.y + vec3f(it.m2.x, it.m2.y, it.m2.z) * g.z);
		}
		var w = pow(abs(k), vec3f(7.0)); w = max(w / (w.x + w.y + w.z) - 0.07, vec3f(0.0)); w /= w.x + w.y + w.z;
		let X = axis(it, flags, moves, vec3f(1.0, 0.0, 0.0)); let Y = axis(it, flags, moves, vec3f(0.0, 1.0, 0.0)); let Z = axis(it, flags, moves, vec3f(0.0, 0.0, 1.0));
		if (w.x > 0.0) { sides[sideCount] = Side(vec2f(q.z, -q.y), vec2f(dx.z, -dx.y), vec2f(dy.z, -dy.y), Z, -Y, w.x); sideCount++; }
		if (w.y > 0.0) { sides[sideCount] = Side(q.xz, dx.xz, dy.xz, X, Z, w.y); sideCount++; }
		if (w.z > 0.0) { sides[sideCount] = Side(vec2f(q.x, -q.y), vec2f(dx.x, -dx.y), vec2f(dy.x, -dy.y), X, -Y, w.z); sideCount++; }
	} else {
		// Neigung aus der Kachel in den Raum drehen, ohne gespeicherte Tangenten.
		// Die Bildpunkte zählen nach unten, deshalb diese Reihenfolge. Andersherum würden aus Nieten Dellen
		let a = cross(geo, py); let b = cross(px, geo);
		let T = a * ux.x + b * uy.x; let B = a * ux.y + b * uy.y;
		let l = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
		sides[0] = Side(v.uv, ux, uy, T * l, B * l, 1.0); sideCount = 1u;
	}

	if ((m.flags & IS_VARIED) != 0u && !moves) {
		let l = textureSampleLevel(noise3d, sWrap, p * 0.13 + vec3f(0.31, 0.77, 0.13), 0.0).y * 6.0; let i = floor(l);
		variedA = fract(vec2f(0.37, 0.71) * i); variedB = fract(vec2f(0.37, 0.71) * (i + 1.0)); variedK = smoothstep(0.36, 0.64, l - i);
	}
	let fine = select(1.0, 4.5, isFine);

	// Werkstoff aus dem Foto, dazu Nähte und Nieten aus dem gerechneten Muster
	let shift = select(vec2f(0.0), seed, (flags & IS_SINGLE) != 0u || moves);
	var s: Photo;
	let isModel = (m.flags & IS_MODEL) != 0u;
	if (isModel) { s = skin(u32(m.photo)); } else if (m.photo >= 0.0) { s = photo(u32(m.photo), m.photoTile, shift); } else { s = Photo(vec3f(0.5), 1.0, vec3f(0.0), 0.5, 1.0); }
	var seams = vec4f(0.0, 0.0, 0.5, 0.5);
	var d = s.d * m.bump;
	if (m.pattern >= 0.0) { let b = baked(u32(m.pattern), m.tile); d += b.d; seams = b.mask; s.cav *= b.cav; }

	n = normalize(geo + d);

	// Offene See: Wellenzüge mit spitzen Kämmen, die in einem Fächer um den Wind laufen und in Gruppen kommen und gehen
	var chop = 0.0; var foam = 0.0;
	if ((m.flags & WAVES) != 0u && geo.y > 0.5) {
		let far = distance(p, F.camPos); let gale = F.hand.z;
		// So viel Wasser deckt ein Bildpunkt ab. Was kürzer ist, wird zu Rauheit statt zu Flimmern
		let foot = far * 2.0 * F.tanY * F.size.w * sqrt(1.0 + pow(far / max(abs(F.camPos.y - p.y), 1.0), 2.0) * 0.12);
		let bend = textureSampleLevel(noise3d, sWrap, vec3f(p.xz * 0.0047, F.time * 0.0011), 0.0).xyz - 0.5;
		let g0 = textureSampleLevel(noise3d, sWrap, vec3f(p.xz * 0.0131 + bend.xy * 0.2, F.time * 0.0060), 0.0);
		let g1 = textureSampleLevel(noise3d, sWrap, vec3f(p.zx * 0.0490 + bend.yz * 0.3, F.time * 0.0140), 0.0);
		var tilt = vec2f(0.0); var crest = 0.0; var long = 24.0;
		for (var i = 0; i < 8; i++) {
			let f = f32(i); let side = select(-1.0, 1.0, i % 2 == 0);
			let w = side * (0.16 + 0.085 * f) + 0.25; let dir = vec2f(sin(w), cos(w));
			let k = TAU / long;
			let wave = (dot(p.xz, dir) + bend.y * 16.0 + (g0.x - 0.5) * long * 0.9) * k - sqrt(9.81 * k) * F.time + f * 2.4;
			let group = smoothstep(0.30, 0.70, select(g1, g0, i < 4)[i % 4]);
			let seen = 1.0 - smoothstep(0.12, 0.48, foot / long);
			// Ein Kamm ist spitz, ein Tal ist flach
			let rise = exp(1.5 * (sin(wave) - 1.0)) * group;
			tilt += dir * rise * cos(wave) * seen * mix(0.19, 0.36, gale);
			crest += rise * select(0.35, 1.0, i < 3) * seen;
			chop += (1.0 - seen) * 0.125;
			long *= 0.66;
		}
		let fine = textureSampleLevel(noise3d, sWrap, vec3f(p.xz * 0.43 + vec2f(0.02, -0.10) * F.time, F.time * 0.05), 0.0);
		n = normalize(vec3f(-tilt.x + (fine.x - 0.5) * 0.22 * (1.0 - chop), 1.0, -tilt.y + (fine.y - 0.5) * 0.22 * (1.0 - chop)));
		// Schaum bricht im Sturm von den Kämmen und steht immer am Rumpf
		let lace = textureSampleLevel(noise3d, sWrap, vec3f(p.xz * 0.11 + bend.xy, F.time * 0.018), 0.0);
		let web = lace.w * 0.55 + fine.z * 0.45;
		foam = smoothstep(0.95, 1.9, crest + (web - 0.5) * 1.6) * gale * 0.85;
		let hull = length(max(abs(p.xz - vec2f(0.0, -26.0)) - vec2f(7.3, 41.0), vec2f(0.0)));
		foam = max(foam, smoothstep(0.42, 0.66, web + 0.42 * exp(-hull * 0.55) - 0.12 - 0.09 * hull) * exp(-hull * 0.30));
	}
	// Wasser im Becken: nur kleine, träge Wellen
	if ((m.flags & POOL) != 0u && geo.y > 0.5) {
		let a = textureSampleLevel(noise3d, sWrap, vec3f(p.xz * 0.17 + vec2f(F.time * 0.010, -F.time * 0.007), F.time * 0.016), 0.0).xy - 0.5;
		let b = textureSampleLevel(noise3d, sWrap, vec3f(p.zx * 0.62 + vec2f(-F.time * 0.026, F.time * 0.019), F.time * 0.035), 0.0).xy - 0.5;
		n = normalize(vec3f(a * 0.30 + b * 0.17 / (1.0 + distance(p, F.camPos) * 0.06), 1.0).xzy);
	}

	let edge = select(v.col.x, 0.0, (m.flags & IS_SKIN) != 0u);
	let shade = v.col.y;
	let high = unpack2x16float(it.info.w);
	let up = geo.y;
	let wallness = 1.0 - abs(up);
	// Große und kleine Flecken, damit sich nichts sichtbar wiederholt. Bewegliches trägt seine mit sich
	let spot = select(p, v.local * fine * fine * 0.6 + vec3f(seed, seed.x + seed.y) * 9.0, moves);
	let grit = textureSampleLevel(noise3d, sWrap, spot * 0.61, 0.0);
	let wide = select(fray, textureSampleLevel(noise3d, sWrap, spot * 0.23, 0.0), moves);
	let broad = wide.y;
	let isPainted = (m.flags & PAINTED) != 0u;

	var tint = select(m.colorA, vec3f(1.0), isModel);
	if ((m.flags & TWO_TONE) != 0u) {
		let k = p.y - high.x;
		tint = select(m.colorB, m.colorA, k > 0.0);
		tint = mix(tint, vec3f(0.50, 0.38, 0.15), step(abs(k - 0.02), 0.02));
	}
	// Haut: An Lippen, Wangen und Nase scheint das Blut durch, der Anteil steht in den Ecken
	if ((m.flags & IS_SKIN) != 0u) {
		// Keine Haut ist überall gleich rot, und wo die Sonne hinkommt, hat sie Sommersprossen
		let flush = textureSampleLevel(noise3d, sWrap, v.local * 11.0, 0.0).x + textureSampleLevel(noise3d, sWrap, v.local * 37.0, 0.0).y - 1.0;
		let fleck = smoothstep(0.66, 0.78, textureSampleLevel(noise3d, sWrap, v.local * 83.0, 0.0).z) * smoothstep(0.06, 0.2, v.col.x) * smoothstep(0.5, 0.4, v.col.x);
		tint = mix(m.colorA, m.colorB, sat(v.col.x + flush * 0.3)) * mix(vec3f(1.0), vec3f(0.80, 0.68, 0.60), fleck * 0.7);
	}
	tint *= unpack4x8unorm(it.info.y).rgb * v.col.z;
	var rough = clamp(m.rough + (s.rough - 0.5) * m.grit, 0.04, 1.0);
	rough = mix(mix(rough, 0.27, chop), 0.78, foam);
	// Lippen sind feuchter als die Haut um sie herum
	if ((m.flags & IS_SKIN) != 0u) { rough -= 0.16 * smoothstep(0.5, 0.78, v.col.x); }
	var metal = select(m.metal, s.mask, isModel);
	// Ein Bildschirm soll in jedem Raum gleich hell wirken, eine Lampe nicht
	var glow = m.glow * (1.0 + high.y) / select(1.0, eye[0], (m.flags & SCREEN) != 0u);
	// Eine Lampe, die nicht brennt, zeigt mattes Glas vor einem Spiegel statt ihrer Leuchtfarbe
	if (m.glow > 0.0 && (m.flags & SCREEN) == 0u) { let off = sat(-high.y); tint = mix(tint, vec3f(0.30, 0.31, 0.31), off); rough = mix(rough, 0.16, off); }
	// Auf einem Schirm dunkelt die Schattierung das Leuchten selbst ab, so verblasst die Spur des Zeigers
	if ((m.flags & SCREEN) != 0u) { glow *= shade; tint *= shade * shade * sat(1.0 + high.y); }

	// Werft: Der Anstrich fehlt noch. Rostschutz, mit der Rolle von oben nach unten gestrichen, an den Nähten und wo er vergessen wurde blanker Stahl mit Anlauffarben.
	var bare = 0.0;
	if (isPainted && era.w.x > 0.01) {
		let coat = textureSampleLevel(noise3d, sWrap, vec3f((p.x + p.z) * 0.33, p.y * 0.09, 0.5), 0.0).z;
		let primer = mix(vec3f(0.255, 0.066, 0.036), vec3f(0.190, 0.074, 0.048), smoothstep(0.35, 0.65, coat * 0.65 + grit.y * 0.35));
		tint = mix(tint, primer, era.w.x);
		rough = mix(rough, 0.72 + (s.rough - 0.5) * 0.3, era.w.x);
		bare = max(smoothstep(0.50, 0.85, seams.g + edge * 0.3 + (fray.z - 0.5) * 0.6), smoothstep(0.655, 0.69, grit.x * 0.6 + fray.x * 0.4)) * era.w.x;
	}

	// Helle und dunkle Stellen aus dem Foto, etwas gestreckt oder gedämpft
	var base = tint * mix(vec3f(1.0), s.c * 2.0, m.contrast) * (0.90 + 0.2 * broad);
	base = mix(base, vec3f(0.60, 0.68, 0.72), foam);

	// Was Zeit und Salz damit machen
	// Rost sitzt in Nestern, unten an der Wand und unter der Decke, dazwischen hält der Lack
	let nest = smoothstep(0.50, 0.68, broad * 0.62 + grit.x * 0.38);
	let foot = select(0.0, exp(-max(p.y - high.x + 1.15, 0.0) * 5.5), (m.flags & TWO_TONE) != 0u);
	let rustiness = m.rust * (0.06 + 0.95 * nest + 0.55 * foot) + it.more.x * 0.6 + era.w.w * 0.55 - era.w.x * 0.9;
	let bumps = smoothstep(select(0.46, 0.38, isFine), select(0.66, 0.60, isFine), grit.y * 0.55 + wide.z * 0.45);
	let wear = m.wear * (0.05 + 0.75 * bumps) + it.more.x * 0.5 + era.w.w * 0.3 - era.w.x * 0.9;
	if (isPainted) {
		if (bare > 0.01) {
			let steel = tone(STEEL, 0.9 * fine, shift);
			let heat = smoothstep(0.35, 0.55, seams.g) * (1.0 - smoothstep(0.55, 0.75, seams.g));
			base = mix(base, steel.rgb * 2.0 * mix(vec3f(0.30, 0.30, 0.31), vec3f(0.22, 0.18, 0.30), heat * 0.6), bare);
			metal = mix(metal, 0.9, bare); rough = mix(rough, 0.42, bare);
		}
		// Rost läuft aus Nähten und Ecken in den Lack
		let r = sat(rustiness * (1.0 + (1.0 - shade) * 0.8) + m.rust * seams.g * (0.12 + 0.5 * nest));
		if (r > 0.02) {
			let stain = tone(select(STAINS, RUIN, era.w.w > 0.5), select(0.42, 0.55, era.w.w > 0.5) * fine, shift);
			let t = r * 0.5;
			let rusty = 1.0 - smoothstep(t - 0.07, t + 0.05, stain.a);
			base *= mix(vec3f(1.0), min(stain.rgb * 2.0, vec3f(1.2)), smoothstep(0.50, 0.62, stain.a) * sat(r * 1.6));
			base = mix(base, base * vec3f(0.80, 0.58, 0.40), sat(1.0 - abs(stain.a - t) * 7.0) * 0.7 * sat(r * 2.0));
			base = mix(base, stain.rgb * 0.9, rusty);
			metal *= 1.0 - rusty; rough = mix(rough, 0.88, rusty);
		}
		// An Kanten und dort, wo man anstößt, platzt er ab
		let w = sat(wear + edge * m.wear * (select(0.12, 0.5, isFine) + 0.75 * bumps) + seams.r * m.wear * 0.3 - era.w.x);
		if (w > 0.03) {
			// Die Maske ist ein Abstandsfeld: Mit tieferer Schwelle bliebe von den größten Flecken nur das Gerippe, überall derselbe Splitter.
			// Deshalb entscheidet Rauschen aus dem Raum, welcher Fleck da ist, und der behält seinen Umriss
			let chip = photo(CHIPS, 1.2 * fine, shift + (wide.xz - 0.5) * 0.3);
			let t = 0.46; let left = chip.mask + 0.6 * smoothstep(-0.04, 0.04, smoothstep(0.24, 0.76, grit.x) - w * w * sqrt(w));
			let gone = 1.0 - smoothstep(t - 0.018, t + 0.018, left);
			let rim = (1.0 - smoothstep(t, t + 0.10, left)) * (1.0 - gone);
			base = mix(base, base * 0.72, rim * 0.6);
			n = normalize(n + chip.d * 0.8 * max(gone, rim));
			if (isFine) {
				// Werkzeug, das jeden Tag benutzt wird, rostet unter dem Lack nicht, es wird blank
				base = mix(base, vec3f(0.33, 0.33, 0.32) * (0.5 + chip.c.r), gone); metal = mix(metal, 0.9, gone); rough = mix(rough, 0.42, gone);
			} else {
				// Darunter kommt angelaufener Stahl mit Resten der Grundierung zum Vorschein. Zu dunkel sähe er aus wie ein Loch
				base = mix(base, chip.c * vec3f(1.7, 1.35, 1.10) + vec3f(0.050, 0.032, 0.022), gone); metal *= 1.0 - gone * 0.7; rough = mix(rough, 0.66, gone);
			}
		}
	} else if (m.metal > 0.5) {
		// Blankes rostet, wo es im Foto rostet, je nach Zustand weiter oder gar nicht
		let t = sat(rustiness * (1.0 + (1.0 - shade) + (1.0 - s.cav)) + era.w.w * 0.3) * 0.5;
		let rusty = (1.0 - smoothstep(t - 0.10, t + 0.06, s.mask)) * step(0.02, t);
		base = mix(base, s.c * vec3f(0.9, 0.8, 0.7), rusty);
		if (era.w.w > 0.02) {
			let old = tone(RUIN, 0.55, shift);
			let k = (1.0 - smoothstep(0.30, 0.50, old.a)) * era.w.w * sat(m.rust * 3.0);
			base = mix(base, old.rgb, k); metal *= 1.0 - k; rough = mix(rough, 0.9, k);
		}
		metal *= 1.0 - rusty; rough = mix(rough - edge * 0.06, 0.86, rusty);
	}

	// Schmutz sammelt sich in Vertiefungen und läuft an Wänden herunter.
	let streak = smoothstep(0.50, 0.74, streak0(p)) * wallness * select(1.0, 0.0, moves);
	let dirt = sat((1.0 - s.cav) * 0.9 + (1.0 - shade) * 0.55 + streak * 0.35 + (grit.z - 0.5) * 0.5) * m.dirt;
	base = mix(base, base * vec3f(0.40, 0.35, 0.29), dirt);
	rough = mix(rough, 0.86, dirt * 0.5);

	// Nässe: Pfützen stehen in den Mulden des Bodens.
	var wet = it.more.z + era.w.w * 0.55;
	if ((m.flags & IS_FLOOR) != 0u && up > 0.7) {
		let pool = textureSampleLevel(noise3d, sWrap, vec3f(p.x * 0.11, 0.37, p.z * 0.11), 0.0);
		// Am Rand ragen die Erhebungen noch heraus. Sind sie kleiner als ein Bildpunkt, blieben davon nur Punkte übrig, dort läuft er weich aus
		let far = smoothstep(0.002, 0.008, length(sides[0].dx) + length(sides[0].dy)); let brim = 0.0075 + 0.01 * wet + 0.012 * far;
		let level = pool.x * 0.75 + pool.z * 0.25 - mix(s.cav, 0.85, far) * 0.05;
		let puddle = smoothstep(0.5925 - wet * 0.21 - brim, 0.5925 - wet * 0.21 + brim, level) * step(0.001, wet) * (1.0 - era.w.z);
		base *= 1.0 - 0.45 * max(puddle, wet * 0.5);
		rough = mix(mix(rough, rough * 0.62, sat(wet)), 0.045, puddle);
		n = normalize(mix(n, geo, puddle * 0.97));
		metal *= 1.0 - puddle * 0.7;
	} else if (wet > 0.0) {
		base *= 1.0 - 0.35 * sat(wet); rough = mix(rough, 0.2, sat(wet) * 0.7);
	}

	// Bewuchs in der Tiefe: Algen in den Winkeln, Seepocken in Nestern, hier und da leuchtet etwas.
	if (era.w.w > 0.01 && (m.flags & (NO_FROST | IS_SKIN)) == 0u) {
		let g = baked(GROWTH, 0.45);
		let nest = smoothstep(0.50, 0.66, fray.x * 0.65 + fray.z * 0.35 + (1.0 - s.cav) * 0.2 + edge * 0.05);
		let slime = smoothstep(0.38, 0.62, fray.x * 0.6 + streak0(p) * 0.4 + (1.0 - shade) * 0.2);
		base = mix(base, vec3f(0.020, 0.040, 0.026) * (0.6 + 1.8 * lum(s.c)), slime * 0.8 * era.w.w);
		let shell = g.mask.r * nest * era.w.w;
		base = mix(base, mix(vec3f(0.10, 0.10, 0.075), vec3f(0.26, 0.25, 0.20), g.mask.a), smoothstep(0.15, 0.5, shell) * 0.85);
		n = normalize(n + g.d * sat(shell * 2.0));
		rough = mix(rough, 0.55, max(slime, shell) * era.w.w); metal *= 1.0 - max(slime * 0.8, shell) * era.w.w;
		let lure = step(0.90, g.mask.a) * smoothstep(0.35, 0.9, g.mask.r) * smoothstep(0.52, 0.62, fray.z) * era.w.w;
		base = mix(base, vec3f(0.10, 0.85, 0.72), lure); glow += lure * (1.6 + 1.2 * sin(F.time * 0.9 + p.x * 2.0 + p.z * 1.3));
	}

	if (COLD > 1u && (m.flags & IS_ICE) != 0u) {
		// Glatt und klar, an der Oberfläche leicht gewellt, oben liegt Schnee
		let q = select(p, v.local, moves);
		let dent = textureSampleLevel(noise3d, sWrap, q * 0.9, 0.0).xyz - 0.5;
		let pit = textureSampleLevel(noise3d, sWrap, q * 4.3, 0.0).xyz - 0.5;
		// In der Ferne bleibt nur das Große, sonst rieselt es auf den Eisbergen
		let away = distance(p, F.camPos); let close = 1.0 / (1.0 + away * away * 0.0016);
		n = normalize(geo + dent * 0.30 * mix(0.35, 1.0, close) + (pit * 0.16 + d * 0.25) * close);
		base = intoIce(q, n, hash31(floor(p * 800.0))) * mix(vec3f(1.0), s.c * 2.0, 0.18);
		base = mix(vec3f(0.33, 0.49, 0.58) * (0.45 + 1.1 * textureSampleLevel(noise3d, sWrap, p * vec3f(0.021, 0.055, 0.021), 0.0).x), base, mix(0.25, 1.0, close));
		// Durch Dünnes scheint das Licht hindurch
		base = mix(base, vec3f(0.50, 0.68, 0.74), edge * 0.72);
		rough = mix(0.50, 0.10 + 0.22 * smoothstep(0.4, 0.7, grit.x) + 0.1 * pit.x, close);
		metal = 0.0;
		var cold = geo;
		let snow = fresh(p, geo, &cold);
		// dirt heißt bei Eis: alter, verharschter Schnee, grauer und stellenweise bis aufs Eis abgeweht
		let blown = m.dirt * smoothstep(0.53, 0.60, grit.x * 0.5 + fray.z * 0.5);
		let firn = 1.0 - m.dirt * (0.34 - 0.24 * smoothstep(0.35, 0.65, grit.y));
		let lie = smoothstep(0.50, 0.66, up + (fray.x - 0.5) * 0.7 + (grit.x - 0.5) * 0.45 + (grit.z - 0.5) * 0.18) * (1.0 - 0.7 * blown);
		// An Kanten und in Mulden haftet Raureif
		let rime = smoothstep(0.52, 0.72, grit.x * 0.7 + fray.z * 0.3 + max(up, 0.0) * 0.25) * 0.4 * close;
		let k = max(lie, rime);
		base = mix(base, snow.rgb * firn, k); rough = mix(rough, snow.a, k); n = normalize(mix(n, cold, k));
	}
	if (COLD > 1u && (m.flags & IS_SNOW) != 0u) {
		let snow = fresh(p, geo, &n);
		base = snow.rgb; rough = snow.a;
	}

	// Reif: ein heller Schleier auf allem, dichter in Fugen und Ecken, und auf Waagerechtem liegt Schnee.
	let frost = select(era.w.z + it.more.y, 0.0, (m.flags & NO_FROST) != 0u);
	if (COLD > 0u && frost > 0.01) {
		var cold = geo;
		let snow = fresh(p, geo, &cold);
		// Wo nur wenig Kälte hinkommt, bleibt es ein Hauch
		let cover = sat(frost) * sat(frost);
		// Feine Kristalle, die in Federn über die Fläche wachsen
		let warp = textureSampleLevel(noise3d, sWrap, spot * 1.3, 0.0).xyz - 0.5;
		let fern = textureSampleLevel(noise3d, sWrap, spot * vec3f(4.1, 2.2, 4.1) + warp * 1.6, 0.0);
		let grain = textureSampleLevel(noise3d, sWrap, spot * 11.0, 0.0).x;
		let feather = fern.x * 0.55 + grain * 0.45;
		// Was liegt: weicher, ungleicher Rand, auf dem Boden geschlossen
		let lie = smoothstep(0.42, 0.62, up + (fray.x - 0.5) * 0.45 + (grit.x - 0.5) * 0.3);
		// Was haftet: überall etwas, mehr in Nähten, an Kanten und in den Winkeln
		let hold = 0.30 + 0.75 * (broad - 0.5) + 0.55 * (grit.x - 0.5) + (1.0 - s.cav) * 0.30 + seams.g * 0.35 + edge * 0.22 + (1.0 - shade) * 0.45;
		let veil = mix(0.34, 0.92, smoothstep(0.18, 0.86, hold + (feather - 0.5) * 0.75));
		let k = max(lie, veil * mix(0.55, 1.0, cover)) * cover;
		// Darunter verliert der Lack seine Farbe
		base = mix(base, vec3f(lum(base)) * vec3f(0.85, 0.97, 1.08), 0.5 * cover);
		base = mix(base, mix(vec3f(0.50, 0.60, 0.68), snow.rgb, max(lie, smoothstep(0.35, 0.9, veil))), k);
		rough = mix(rough, snow.a, k);
		metal *= 1.0 - k;
		n = normalize(mix(n, mix(normalize(n + (warp + (fern.xyz - 0.5) * 0.8) * 0.35), cold, lie), k));
	}

	// Die Grenze zwischen zwei Zeiten glüht.
	var light = vec3f(0.0);
	if (!isHand) { light = vec3f(0.35, 0.75, 1.0) * era.edge * era.edge * (smoothstep(0.42, 0.5, fray.z) * 0.8 + 0.2) * 2.2 / eye[0]; }
	let sum = base * glow + light;
	let strength = max(sum.r, max(sum.g, sum.b));
	if (strength > 0.002) {
		// Leuchtendes speichert seine Farbe im Farbkanal und seine Stärke getrennt.
		let k = sat(strength * 2.0);
		base = mix(base, sum / strength, k);
	}

	var o: Target;
	let ao = sat(s.cav * shade);
	o.base = vec4f(sqrt(sat3(base)), (round(sat(metal) * 7.0) * 32.0 + round(ao * 31.0)) / 255.0);
	o.surf = vec4f(octEncode(n), rough, select(0.0, strength, strength > 0.002));
	// Haut leuchtet nicht, sie lässt Licht durch: unter null, je dünner, desto tiefer
	if ((m.flags & IS_SKIN) != 0u && strength <= 0.002) { o.surf.w = -1.0 - select(0.0, sat(v.uv.x), (m.flags & IS_THIN) != 0u); }
	o.motion = (v.now.xy / v.now.z - v.before.xy / v.before.z) * vec2f(0.5, -0.5);
	return o;
}
`,"./shaders/gi.wgsl":`// Lichtsonden: Strahlen in alle Richtungen schicken und das Ergebnis mischen.
#include "common"
#include "scene"

@group(2) @binding(0) var<storage, read> todo: array<vec4i>;        // Zelle und ob sie neu ist
@group(2) @binding(1) var<storage, read_write> rays: array<vec4f>;
@group(2) @binding(2) var irrOut: texture_storage_2d<rgba16float, write>;
@group(2) @binding(3) var disOut: texture_storage_2d<rgba16float, write>;

fn spinQ() -> vec4f { return F.probeSpin; }
fn fib(i: u32, n: u32) -> vec3f {
	let z = 1.0 - (2.0 * f32(i) + 1.0) / f32(n); let a = f32(i) * 2.39996323; let r = sqrt(max(0.0, 1.0 - z * z));
	return qRot(spinQ(), vec3f(r * cos(a), z, r * sin(a)));
}

@compute @workgroup_size(8, 8) fn shoot(@builtin(global_invocation_id) id: vec3u) {
	let count = F.probeDims.w; let probe = id.x; let ray = id.y;
	if (probe >= arrayLength(&todo) || ray >= count || todo[probe].w < 0) { return; }
	seedWith(probe, ray, F.frame);
	let at = probeAt(todo[probe].xyz); let d = fib(ray, count);
	var h: Hit; var out = vec4f(0.0);
	if (trace(at, d, 60.0, false, &h)) {
		if (h.inside) { out = vec4f(0.0, 0.0, 0.0, -1.0); }
		else { gapOfRays = h.t * 1.8 / sqrt(f32(count)); out = vec4f(shadeHit(at + d * h.t, h.n, d, solids[h.id], false), h.t); }
	} else { out = vec4f(skyColor(d, 0.0), 60.0); }
	out = vec4f(min(out.rgb, vec3f(24.0)), out.a);
	rays[probe * count + ray] = out;
}

/// Die Randpunkte einer Kachel wiederholen die gegenüberliegende Seite, damit weich gelesen werden kann.
fn inner(t: vec2i, n: i32) -> vec2i {
	var p = t - 1; let e = n - 3;
	if (p.x < 0 || p.x > e) { p = vec2i(clamp(p.x, 0, e), e - p.y); }
	if (p.y < 0 || p.y > e) { p = vec2i(e - p.x, clamp(p.y, 0, e)); }
	return clamp(p, vec2i(0), vec2i(e));
}

@compute @workgroup_size(8, 8) fn mixIrradiance(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_id) l: vec3u) {
	if (g.x >= arrayLength(&todo) || todo[g.x].w < 0) { return; }
	let job = todo[g.x]; let slot = probeSlot(job.xyz); let corner = vec2i(probeTexel(slot) * IRR); let n = F.probeDims.w;
	let e = (vec2f(inner(vec2i(l.xy), 8)) + 0.5) / 6.0 * 2.0 - 1.0; let dir = octDecode(e);
	var sum = vec3f(0.0); var total = 0.0; var buried = 0.0;
	for (var i = 0u; i < n; i++) {
		let r = rays[g.x * n + i];
		if (r.w < 0.0) { buried += 1.0; continue; }
		let w = max(dot(dir, fib(i, n)), 0.0);
		sum += r.rgb * w; total += w;
	}
	let at = corner + vec2i(l.xy);
	let old = textureLoad(irradiance, at, 0);
	let alive = select(0.0, 1.0, buried < f32(n) * 0.2);
	// Halbkugel-Mittel mal PI ergibt die Beleuchtungsstärke.
	var now = sum / max(total, 1e-4) * PI;
	if (job.w == 0 && old.a > 0.0) {
		let change = abs(lum(now) - lum(old.rgb)) / max(max(lum(now), lum(old.rgb)), 0.02);
		let k = mix(0.055, 0.30, smoothstep(0.35, 0.9, change)) * f32(job.w == 0);
		now = mix(old.rgb, now, k);
	}
	textureStore(irrOut, at, vec4f(now, alive));
}

@compute @workgroup_size(16, 16) fn mixDistance(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_id) l: vec3u) {
	if (g.x >= arrayLength(&todo) || todo[g.x].w < 0) { return; }
	let job = todo[g.x]; let slot = probeSlot(job.xyz); let corner = vec2i(probeTexel(slot) * DIS); let n = F.probeDims.w;
	let e = (vec2f(inner(vec2i(l.xy), 16)) + 0.5) / 14.0 * 2.0 - 1.0; let dir = octDecode(e);
	let far = F.probe.w * 2.2;
	var sum = vec2f(0.0); var total = 0.0;
	for (var i = 0u; i < n; i++) {
		let r = rays[g.x * n + i]; let d = min(abs(r.w), far);
		let w = pow(max(dot(dir, fib(i, n)), 0.0), 40.0);
		sum += vec2f(d, d * d) * w; total += w;
	}
	let at = corner + vec2i(l.xy); let old = textureLoad(distances, at, 0).xy;
	var now = select(old, sum / max(total, 1e-5), total > 1e-5);
	if (job.w == 0) { now = mix(old, now, 0.08); }
	textureStore(disOut, at, vec4f(now, 0.0, 0.0));
}
`,"./shaders/haze.wgsl":`// Dunst: Das Sichtfeld ist in kleine Räume geteilt, jeder sammelt das Licht, das durch ihn fällt.
#include "common"
#include "scene"
#include "cluster"
@group(2) @binding(0) var<storage, read> clusters: array<u32>;
@group(2) @binding(1) var oldTex: texture_3d<f32>;
@group(2) @binding(2) var outTex: texture_storage_3d<rgba16float, write>;

fn depthOf(w: f32) -> f32 { return 0.2 * pow(F.fogColor.w / 0.2, w); }

/// Wie viel von einer Zelle füllt der leuchtende Saum einer Flut? Er ist 9 cm dick, eine Zelle in der Ferne Meter tief.
/// Einzelne Proben träfen ihn nur ab und zu und ergäben flimmernde Kästchen. Hier wird er so breit wie die Zelle und entsprechend schwächer.
fn frontIn(p: vec3f, deep: vec3f, wide: f32, fray: f32) -> f32 {
	if (F.zoneCount == 0u || isHeld(p)) { return 0.0; }
	var sum = 0.0;
	for (var i = 0u; i < F.zoneCount; i++) {
		let z = F.zones[i]; if (z.info.w <= 0.0) { continue; }
		let d = zoneDist(z, p, false); let across = abs(zoneDist(z, p + deep * 0.5, false) - zoneDist(z, p - deep * 0.5, false));
		let w = max(0.09, 0.6 * (across + wide)); let x = (d + (fray - 0.5) * z.b.w) / w;
		sum += z.info.w * 0.09 / w * exp(-x * x * 0.8);
	}
	return sum;
}

/// Der Dunst des vorigen Bildes. Schlichtes Mitteln zwischen den Zellen machte ihn beim Umsehen mit jedem Bild weicher,
/// bis der Kegel unter einer Lampe zerfloss. Die vier Proben daneben rechnen das meiste wieder heraus.
fn oldAt(at: vec3f, size: vec2f) -> vec4f {
	let f = fract(at.xy * size - 0.5); let k = 0.5 * f * (1.0 - f); let s = 1.0 / size;
	let mid = textureSampleLevel(oldTex, sClamp, at, 0.0);
	if (max(k.x, k.y) < 0.002) { return mid; }
	let l = textureSampleLevel(oldTex, sClamp, at - vec3f(s.x, 0.0, 0.0), 0.0); let r = textureSampleLevel(oldTex, sClamp, at + vec3f(s.x, 0.0, 0.0), 0.0);
	let u = textureSampleLevel(oldTex, sClamp, at - vec3f(0.0, s.y, 0.0), 0.0); let d = textureSampleLevel(oldTex, sClamp, at + vec3f(0.0, s.y, 0.0), 0.0);
	return max(mid - k.x * (l + r - 2.0 * mid) - k.y * (u + d - 2.0 * mid), vec4f(0.0));
}

@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
	let dims = textureDimensions(outTex); if (any(id >= dims)) { return; }
	let j = vec3f(ign(vec2f(id.xy) + f32(id.z) * 3.7, F.frame), ign(vec2f(id.yx) + f32(id.z) * 5.1 + 40.0, F.frame + 5u), ign(vec2f(id.xy) + f32(id.z) * 9.3 + 90.0, F.frame + 11u));
	let q = (vec3f(id) + j) / vec3f(dims); let z = depthOf(q.z);
	let r = rayDir(q.xy); let dist = z / max(dot(r, F.camFwd), 0.1); let p = F.camPos + r * dist;
	let drift = vec3f(F.time * 0.03, -F.time * 0.012, F.time * 0.02) * F.fog.w;
	let n = textureSampleLevel(noise3d, sWrap, p * 0.11 + drift, 0.0);
	let low = exp(-max(p.y - F.fog.z, 0.0) * 0.55);
	var density = F.fog.x * (0.25 + 1.6 * smoothstep(0.3, 0.75, n.x)) + F.fog.y * low * (0.2 + 1.5 * smoothstep(0.35, 0.7, n.y * 0.5 + n.x * 0.5));
	// Im Sturm jagen dichte Böen vorbei, dazwischen reißt es auf
	if (F.hand.z > 0.01) {
		let squall = textureSampleLevel(noise3d, sWrap, p * vec3f(0.050, 0.085, 0.022) + vec3f(0.02, 0.03, -0.24) * F.time, 0.0);
		density *= mix(1.0, 0.16 + 2.9 * smoothstep(0.38, 0.66, squall.x * 0.75 + squall.z * 0.25), F.hand.z);
	}
	let bd = bubbleDist(p); density += 0.018 * smoothstep(0.1, -0.2, bd);
	var c = vec3f(0.0);
	let k = clusterIndex(q.xy, z); let g = 0.42;
	for (var w = 0u; w < 2u; w++) {
		var m = clusters[k + w];
		while (m != 0u) {
			let i = firstTrailingBit(m) + w * 32u; m &= m - 1u;
			let l = lights[i]; if (l.haze <= 0.0) { continue; }
			let b = beam(l, p); if (lum(b.color) < 1e-4) { continue; }
			let mu = dot(r, b.to); let phase = (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
			c += b.color * l.haze * phase * shadow(l, p, vec3f(0.0), j.x * TAU, 1);
		}
	}
	let slotCell = vec3i(floor(p / F.probe.w)); let lo = vec3i(F.probe.xyz);
	var near = F.fogColor.rgb;
	if (all(slotCell >= lo) && all(slotCell < lo + vec3i(F.probeDims.xyz))) {
		let t = probeTexel(probeSlot(slotCell)); let s = vec2f(textureDimensions(irradiance));
		let a = textureSampleLevel(irradiance, sClamp, (t * IRR + 4.0) / s, 0.0); let b = textureSampleLevel(irradiance, sClamp, (t * IRR + 1.2) / s, 0.0);
		near += (a.rgb * a.a + b.rgb * b.a) * 0.5 / (4.0 * PI);
	}
	c += near;
	c += vec3f(0.15, 0.55, 0.8) * smoothstep(0.1, -0.3, bd) * 0.06;
	// Der Saum wird in der Mitte der Zelle bestimmt, ohne Zufall
	let m = (vec3f(id) + 0.5) / vec3f(dims); let rm = rayDir(m.xy); let km = 1.0 / max(dot(rm, F.camFwd), 0.1); let zm = depthOf(m.z);
	let pm = F.camPos + rm * zm * km; let deep = rm * km * (depthOf((f32(id.z) + 1.0) / f32(dims.z)) - depthOf(f32(id.z) / f32(dims.z)));
	let wide = zm * length(rayDir(m.xy + vec2f(1.0 / f32(dims.x), 0.0)) - rm);
	// In der Ferne läuft er aus, sonst endete er am Himmel mit einer harten Kante
	let front = frontIn(pm, deep, wide, textureSampleLevel(noise3d, sWrap, pm * 0.11 + drift, 0.0).x) * (1.0 - smoothstep(0.2, 0.85, m.z * m.z * 1.15 - 0.15 + 0.4 * zm / F.fogColor.w));
	var out = vec4f(c * density + c * front * 0.10 + vec3f(0.35, 0.75, 1.0) * front * (0.6 * density + 0.04), density + front * 0.10);
	let pc = F.prevViewProjStable * vec4f(F.camPos + rayDir((vec2f(id.xy) + 0.5) / vec2f(dims.xy)) * depthOf((f32(id.z) + 0.5) / f32(dims.z)) / max(dot(r, F.camFwd), 0.1), 1.0);
	let pw = log(max(pc.w, 0.2) / 0.2) / log(F.fogColor.w / 0.2); let puvw = vec3f(toUv(pc), pw);
	if (pc.w > 0.0 && all(puvw > vec3f(0.0)) && all(puvw < vec3f(1.0)) && (F.flags & 1u) == 0u) {
		// Feines geht beim Umrechnen trotzdem verloren, deshalb ist das Gedächtnis in der Bewegung kürzer
		let moved = length(puvw.xy * vec2f(dims.xy) - vec2f(id.xy) - 0.5);
		out = mix(oldAt(puvw, vec2f(dims.xy)), out, mix(0.09, 0.24, smoothstep(0.05, 0.8, moved)));
	}
	textureStore(outTex, id, out);
}
`,"./shaders/haze_sum.wgsl":`#include "common"
@group(1) @binding(0) var src: texture_3d<f32>;
@group(1) @binding(1) var outTex: texture_storage_3d<rgba16float, write>;
fn depthOf(w: f32) -> f32 { return 0.2 * pow(F.fogColor.w / 0.2, w); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	let dims = textureDimensions(outTex); if (any(id.xy >= dims.xy)) { return; }
	let r = rayDir((vec2f(id.xy) + 0.5) / vec2f(dims.xy)); let k = 1.0 / max(dot(r, F.camFwd), 0.1);
	var light = vec3f(0.0); var through = 1.0;
	for (var z = 0u; z < dims.z; z++) {
		let s = textureLoad(src, vec3u(id.xy, z), 0); let len = (depthOf((f32(z) + 1.0) / f32(dims.z)) - depthOf(f32(z) / f32(dims.z))) * k;
		let t = exp(-s.a * len); light += through * s.rgb * (1.0 - t) / max(s.a, 1e-5); through *= t;
		textureStore(outTex, vec3u(id.xy, z), vec4f(light, through));
	}
}
`,"./shaders/instance.wgsl":`// Alles, was als Körper in der Welt steht, und woraus es besteht.

struct Instance {
	m0: vec4f, m1: vec4f, m2: vec4f,     // Zeilen der Lage
	p0: vec4f, p1: vec4f, p2: vec4f,     // Lage im vorigen Bild
	info: vec4u,   // x: Material | Merkmale << 8, y: Farbton, z: Zeiten | eigene Zeit << 4 | Zufall << 16, w: Höhe der Farbkante, Leuchten
	more: vec4f,   // Abnutzung, Reif, Nässe, Auflösung
}
const IS_HAND = 1u;       // liegt im Raum der Kamera
const HAS_BEND = 2u;      // biegt sich zum nächsten Eintrag hin
const HAS_ERA = 4u;       // gibt es nur in bestimmten Zeiten
const IS_MOVING = 8u;     // trägt sein Muster mit sich
const IS_SINGLE = 16u;    // steht öfter herum und zeigt jedes Mal einen anderen Ausschnitt des Fotos

struct Material {
	colorA: vec3f, pattern: f32,
	colorB: vec3f, tile: f32,
	rough: f32, metal: f32, wear: f32, rust: f32,
	dirt: f32, bump: f32, glow: f32, flags: u32,
	photo: f32, photoTile: f32, contrast: f32, grit: f32,   // Foto oder -1, Kacheln je Meter, wie stark seine Flecken und seine Rauheit zählen
}
const PAINTED = 1u;
const TRIPLANAR = 2u;
const TWO_TONE = 4u;
const IS_FLOOR = 8u;
const NO_FROST = 16u;
const IS_SKIN = 32u;
const WAVES = 64u;
const POOL = 8192u;
const IS_FINE = 512u;    // liegt dicht vor der Linse, Rost und Kratzer sind entsprechend klein
const IS_VARIED = 1024u; // das Foto wechselt von Stelle zu Stelle den Ausschnitt, damit sich nichts wiederholt
const IS_MODEL = 256u;   // trägt sein eigenes Bild
const IS_ICE = 2048u;    // klar genug, dass man ein Stück hineinsieht
const IS_SNOW = 4096u;   // locker und körnig, ganz ohne Foto
const IS_THIN = 16384u;  // Haut, deren Texturecke sagt, wie viel Licht hindurchscheint
const SCREEN = 128u;     // leuchtet unabhängig von der Belichtung gleich hell

fn place(a: vec4f, b: vec4f, c: vec4f, p: vec3f) -> vec3f { let q = vec4f(p, 1.0); return vec3f(dot(a, q), dot(b, q), dot(c, q)); }
fn turn(a: vec4f, b: vec4f, c: vec4f, n: vec3f) -> vec3f { return vec3f(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)); }

/// Was Rost, Reif und Werft aus einer Grundfarbe machen. Für Strahlen, die keine Einzelheiten sehen.
fn roughColor(m: Material, p: vec3f, era: vec4f) -> vec3f {
	var c = m.colorA;
	if ((m.flags & TWO_TONE) != 0u) { c = mix(m.colorB, m.colorA, 0.5); }
	if ((m.flags & PAINTED) != 0u) { c = mix(c, vec3f(0.30, 0.13, 0.08), era.x * 0.7); }
	c = mix(c, vec3f(0.62, 0.72, 0.80), era.z * select(0.55, 0.0, (m.flags & NO_FROST) != 0u));
	return mix(c, c * vec3f(0.35, 0.48, 0.44), era.w * 0.8);
}
`,"./shaders/light.wgsl":`// Setzt das Bild zusammen: Lampen, Licht aus den Sonden, Spiegelungen, Dunst.
#include "common"
#include "scene"
#include "cluster"
#include "shade"

@group(2) @binding(0) var<storage, read> clusters: array<u32>;
@group(2) @binding(1) var baseTex: texture_2d<f32>;
@group(2) @binding(2) var surfTex: texture_2d<f32>;
@group(2) @binding(3) var depthTex: texture_depth_2d;
@group(2) @binding(4) var aoTex: texture_2d<f32>;
@group(2) @binding(5) var mirrorTex: texture_2d<f32>;
@group(2) @binding(6) var hazeTex: texture_3d<f32>;
@group(2) @binding(7) var outTex: texture_storage_2d<rgba16float, write>;

override TAPS: i32 = 10;

fn hazeAt(uv: vec2f, z: f32) -> vec4f {
	let w = log(max(z, 0.2) / 0.2) / log(F.fogColor.w / 0.2);
	return textureSampleLevel(hazeTex, sClamp, vec3f(uv, sat(w)), 0.0);
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	let size = vec2u(F.size.xy); if (any(id.xy >= size)) { return; }
	let px = vec2i(id.xy); let uv = (vec2f(id.xy) + 0.5) * F.size.zw;
	let depth = textureLoad(depthTex, px, 0);
	if (depth <= 0.0) {
		let fog = hazeAt(uv, 1e4);
		textureStore(outTex, px, vec4f(skyColor(rayPx(vec2f(id.xy) + 0.5), 1.0) * fog.a + fog.rgb, 1.0));
		return;
	}
	let g0 = textureLoad(baseTex, px, 0); let g1 = textureLoad(surfTex, px, 0);
	let z = viewZ(depth); let isHand = z < 0.34;
	var s: Surface;
	s.p = worldAt(uv, depth); s.n = octDecode(g1.xy); s.v = normalize(F.camPos - s.p);
	s.base = g0.rgb * g0.rgb; s.rough = clamp(g1.z, 0.04, 1.0);
	// An Kanten und Nieten ändert sich die Richtung von einem Bildpunkt zum nächsten. Dort wird der Glanz breiter, sonst blitzen sie wie Löcher in der Wand.
	// Aus der Tiefe derselben Nachbarn kommt die wahre Neigung der Fläche: Von hinten fällt auch auf Nieten kein Licht.
	var bend = 0.0; var side = array<vec3f, 2>();
	for (var i = 0; i < 2; i++) {
		let o = vec2i(1 - i, i); let a = clamp(px + o, vec2i(0), vec2i(size) - 1); let b = clamp(px - o, vec2i(0), vec2i(size) - 1);
		let da = s.n - octDecode(textureLoad(surfTex, a, 0).xy); let db = s.n - octDecode(textureLoad(surfTex, b, 0).xy);
		bend += dot(da, da) + dot(db, db);
		let za = textureLoad(depthTex, a, 0); let zb = textureLoad(depthTex, b, 0); let step = vec2f(o) * F.size.zw;
		side[i] = select(s.p - worldAt(uv - step, zb), worldAt(uv + step, za) - s.p, abs(za - depth) < abs(zb - depth));
	}
	var geo = normalize(cross(side[0], side[1]) + vec3f(0.0, 1e-12, 0.0)); geo *= sign(dot(geo, s.v) + 1e-6);
	let sure = smoothstep(0.5, 0.8, dot(geo, s.n));
	let sharp = s.rough * s.rough;
	s.rough = sqrt(sqrt(min(sharp * sharp + min(bend * 0.25, 0.2), 1.0)));
	let bits = u32(g0.a * 255.0 + 0.5); s.metal = f32(bits >> 5u) / 7.0;
	var ao = f32(bits & 31u) / 31.0;
	let glow = max(g1.w, 0.0); s.flesh = min(-min(g1.w, 0.0), 1.0); s.thin = max(-g1.w - 1.0, 0.0);
	if (dot(s.n, s.v) < 0.0) { s.n = normalize(s.n + s.v * (0.02 - dot(s.n, s.v))); }

	// Verdeckung und Spiegelbild liegen in halber Größe vor und werden kantentreu vergrößert.
	var sumA = 0.0; var sumM = vec3f(0.0); var total = 0.0;
	let hs = vec2i(textureDimensions(aoTex)); let hp = (vec2f(px) + 0.5) * 0.5 - 0.5; let hb = vec2i(floor(hp)); let hf = hp - floor(hp);
	for (var i = 0; i < 4; i++) {
		let o = vec2i(i & 1, i >> 1); let q = clamp(hb + o, vec2i(0), hs - 1);
		let a = textureLoad(aoTex, q, 0); let b = mix(1.0 - hf, hf, vec2f(o));
		let w = (b.x * b.y + 0.02) * exp(-abs(a.y - z) / (z * 0.015 + 0.004));
		sumA += a.x * w; sumM += textureLoad(mirrorTex, q, 0).rgb * w; total += w;
	}
	if (total > 1e-5) { sumA /= total; sumM /= total; } else { sumA = 1.0; sumM = textureLoad(mirrorTex, clamp(px / 2, vec2i(0), hs - 1), 0).rgb; }
	ao = select(min(ao, sumA), ao, isHand);

	var c = vec3f(0.0);
	let spin = ign(vec2f(id.xy), F.frame) * TAU;
	let k = clusterIndex(uv, z);
	for (var w = 0u; w < 2u; w++) {
		var m = clusters[k + w];
		while (m != 0u) {
			let i = firstTrailingBit(m) + w * 32u; m &= m - 1u;
			let l = lights[i]; let b = beam(l, s.p);
			if (lum(b.color) < 1e-5) { continue; }
			let front = max(mix(1.0, smoothstep(-0.10, 0.02, dot(geo, b.to)), sure), s.flesh);
			if (front <= 0.0) { continue; }
			let e = lit(s, l, b);
			if (lum(e) < 1e-6) { continue; }
			c += e * front * shadow(l, s.p + (s.n * 0.003 + b.to * 0.014 * s.thin) * s.flesh, s.n, spin, TAPS);
		}
	}
	let f0 = reflectance(s); let nv = sat(dot(s.n, s.v));
	var around = indirect(s.p, s.n, s.v);
	// Der Körper, der die Hände trägt, wirft Licht zurück, und das Auge stellt sich auf sie ein. Ohne das waren sie in halbdunklen Räumen nur noch Umrisse.
	if (isHand) { let room = indirect(s.p, vec3f(0.0, 1.0, 0.0), s.v) + indirect(s.p, -s.v, s.v) + indirect(s.p, vec3f(0.0, -1.0, 0.0), s.v); around = max(around, mix(around, room * 0.9, 0.7)); }
	// Helle Flächen werfen auch in Ecken Licht hin und her.
	let bounce = max(vec3f(ao), ((ao * (2.0404 * s.base - 0.3324) - 4.7951 * s.base + 0.6417) * ao + 2.7552 * s.base + 0.6903) * ao);
	c += around * 1.35 / PI * s.base * (1.0 - s.metal) * bounce;
	let env = envBrdf(f0, s.rough, nv);
	let rough = smoothstep(0.50, 0.68, s.rough);
	let soft = indirect(s.p, normalize(mix(reflect(-s.v, s.n), s.n, s.rough * s.rough)), s.v) / PI;
	let specAo = sat(pow(nv + ao, exp2(-16.0 * s.rough - 1.0)) - 1.0 + ao);
	c += mix(sumM, soft, rough) * env * mix(1.0, specAo, max(rough, 0.35)) * (1.0 - 0.45 * s.flesh);
	c += s.base * glow;

	// In der Blase ist das Licht kälter und dünner.
	if (!isHand) { for (var i = 0u; i < 4u; i++) {
		let b = F.bubbles[i];
		if (b.at.w > 0.0) { let inb = smoothstep(0.0, -0.3, distance(s.p, b.at.xyz) - b.at.w) * b.info.w * (1.0 - b.info.x * 0.7); c = mix(c, lum(c) * vec3f(0.62, 0.95, 1.22), inb * 0.45); }
	} }
	// Draußen verschwindet die Weite im Dunst über dem Horizont.
	if (F.hand.w > 0.0) {
		let t = 1.0 - exp(-max(distance(s.p, F.camPos) - 25.0, 0.0) * F.hand.w);
		if (t > 0.002) { c = mix(c, skyColor(normalize(vec3f(-s.v.x, max(-s.v.y, 0.012), -s.v.z)), 0.0), t); }
	}
	let fog = hazeAt(uv, select(z, 0.2, isHand));
	c = c * fog.a + fog.rgb;
	textureStore(outTex, px, vec4f(min(c, vec3f(400.0)), 1.0));
}
`,"./shaders/mip.wgsl":`// Halbiert eine Ebene für die Verkleinerungsstufen.
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>;

fn four(id: vec2u) -> array<vec4f, 4> {
	let p = vec2i(id) * 2;
	return array<vec4f, 4>(textureLoad(src, p, 0), textureLoad(src, p + vec2i(1, 0), 0), textureLoad(src, p + vec2i(0, 1), 0), textureLoad(src, p + vec2i(1, 1), 0));
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	if (any(id.xy >= textureDimensions(dst))) { return; }
	let c = four(id.xy);
	textureStore(dst, id.xy, (c[0] + c[1] + c[2] + c[3]) * 0.25);
}

/// Farben liegen als Wurzel, gemittelt wird das Licht.
@compute @workgroup_size(8, 8) fn colour(@builtin(global_invocation_id) id: vec3u) {
	if (any(id.xy >= textureDimensions(dst))) { return; }
	let c = four(id.xy);
	let light = (c[0].rgb * c[0].rgb + c[1].rgb * c[1].rgb + c[2].rgb * c[2].rgb + c[3].rgb * c[3].rgb) * 0.25;
	textureStore(dst, id.xy, vec4f(sqrt(light), (c[0].a + c[1].a + c[2].a + c[3].a) * 0.25));
}

/// Was an Neigung beim Mitteln verloren geht, wird zu Rauheit. Sonst glitzert Entferntes wie Folie.
@compute @workgroup_size(8, 8) fn relief(@builtin(global_invocation_id) id: vec3u) {
	if (any(id.xy >= textureDimensions(dst))) { return; }
	let c = four(id.xy);
	var n = vec3f(0.0); var rough = 0.0; var hole = 0.0;
	for (var i = 0; i < 4; i++) {
		let t = c[i].xy * 2.0 - 1.0;
		n += vec3f(t, sqrt(max(0.0, 1.0 - dot(t, t)))); rough += c[i].z * c[i].z; hole += c[i].w;
	}
	n *= 0.25;
	let lost = clamp(1.0 - dot(n, n), 0.0, 1.0);
	textureStore(dst, id.xy, vec4f(n.xy * 0.5 + 0.5, clamp(sqrt(rough * 0.25 + lost * 0.5), 0.0, 1.0), hole * 0.25));
}
`,"./shaders/mirror.wgsl":`// Spiegelungen in halber Auflösung: erst im Bild suchen, dann in den groben Körpern der Welt.
#include "common"
#include "scene"

@group(2) @binding(0) var surfTex: texture_2d<f32>;
@group(2) @binding(1) var depthTex: texture_depth_2d;
@group(2) @binding(2) var prevTex: texture_2d<f32>;
@group(2) @binding(3) var outTex: texture_storage_2d<rgba16float, write>;

fn halfPixel(id: vec2u) -> vec2i {
	let o = array<vec2i, 4>(vec2i(0, 0), vec2i(1, 1), vec2i(1, 0), vec2i(0, 1));
	return min(vec2i(id) * 2 + o[F.frame % 4u], vec2i(F.size.xy) - 1);
}
/// Zufällige Spiegelrichtung passend zur Rauheit.
fn halfVector(v: vec3f, a: f32, u: vec2f) -> vec3f {
	let vh = normalize(vec3f(a * v.x, a * v.y, v.z));
	let phi = TAU * u.x; let z = (1.0 - u.y * 0.85) * (1.0 + vh.z) - vh.z; let r = sqrt(sat(1.0 - z * z));
	let h = vec3f(r * cos(phi), r * sin(phi), z) + vh;
	return normalize(vec3f(a * h.x, a * h.y, max(h.z, 1e-4)));
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	if (any(vec2f(id.xy) >= ceil(F.size.xy * 0.5))) { return; }
	let px = halfPixel(id.xy); let depth = textureLoad(depthTex, px, 0);
	if (depth <= 0.0) { textureStore(outTex, id.xy, vec4f(0.0)); return; }
	let g = textureLoad(surfTex, px, 0); let rough = g.z;
	if (rough > 0.69) { textureStore(outTex, id.xy, vec4f(0.0)); return; }
	let uv = (vec2f(px) + 0.5) * F.size.zw; let p = worldAt(uv, depth); let n = octDecode(g.xy); let v = normalize(F.camPos - p);
	seedWith(id.x, id.y, F.frame);
	let u = vec2f(fract(ign(vec2f(id.xy), F.frame) + 0.0), fract(ign(vec2f(id.yx) + 91.7, F.frame + 13u)));
	let B = basis(n); let a = max(rough * rough, 0.0005);
	var vt = transpose(B) * v; vt.z = max(vt.z, 0.02); vt = normalize(vt);
	var d = B * reflect(-vt, halfVector(vt, a, u));
	if (dot(d, n) < 0.0) { d = reflect(d, n); }
	d = normalize(d);
	let start = p + n * (0.004 + 0.0015 * viewZ(depth));

	// Im Bild: entlang des Strahls gehen, bis er hinter einer gezeichneten Fläche verschwindet.
	var color = vec3f(0.0); var found = false; var far = 60.0;
	let along = dot(d, F.camFwd);
	let reach = select(14.0, min(14.0, (viewZ(depth) - 0.4) / max(-along, 1e-3)), along < 0.0);
	if (reach > 0.05) {
		let c0 = F.viewProj * vec4f(start, 1.0); let c1 = F.viewProj * vec4f(start + d * reach, 1.0);
		let a0 = vec3f(toUv(c0), 1.0 / c0.w); let a1 = vec3f(toUv(c1), 1.0 / c1.w);
		var clip = 1.0; let da = a1.xy - a0.xy;
		if (da.x > 0.0) { clip = min(clip, (1.0 - a0.x) / da.x); } else if (da.x < 0.0) { clip = min(clip, -a0.x / da.x); }
		if (da.y > 0.0) { clip = min(clip, (1.0 - a0.y) / da.y); } else if (da.y < 0.0) { clip = min(clip, -a0.y / da.y); }
		let steps = clamp(i32(length(da * clip * F.size.xy) / 7.0), 4, 36);
		let shift = rnd(); var last = 0.0;
		for (var i = 0; i < steps; i++) {
			let t = (f32(i) + shift + 0.15) / f32(steps) * clip; let q = mix(a0, a1, t); let rz = 1.0 / q.z;
			let sz = viewZ(textureLoad(depthTex, vec2i(q.xy * F.size.xy), 0));
			if (sz < rz - 0.006 * rz && sz > 0.36) {
				var lo = last; var hi = t;
				for (var j = 0; j < 4; j++) {
					let m = (lo + hi) * 0.5; let qm = mix(a0, a1, m);
					if (viewZ(textureLoad(depthTex, vec2i(qm.xy * F.size.xy), 0)) < 1.0 / qm.z) { hi = m; } else { lo = m; }
				}
				let qh = mix(a0, a1, hi); let hz = viewZ(textureLoad(depthTex, vec2i(qh.xy * F.size.xy), 0)); let gap = 1.0 / qh.z - hz;
				if (gap < 0.10 + 0.03 * hz) {
					let hn = octDecode(textureLoad(surfTex, vec2i(qh.xy * F.size.xy), 0).xy);
					if (dot(hn, d) < 0.15) {
						let hp = worldAt(qh.xy, textureLoad(depthTex, vec2i(qh.xy * F.size.xy), 0));
						let pc = F.prevViewProjStable * vec4f(hp, 1.0); let puv = toUv(pc);
						if (pc.w > 0.0 && all(puv > vec2f(0.002)) && all(puv < vec2f(0.998))) { color = textureSampleLevel(prevTex, sClamp, puv, 0.0).rgb; far = distance(hp, p); found = true; }
					}
				}
				break;
			}
			last = t;
		}
	}
	if (!found) {
		var h: Hit;
		if (trace(start, d, 60.0, false, &h)) {
			far = h.t;
			if (h.inside) { color = indirect(p, n, v) / PI * 0.5; }
			else { color = shadeHit(start + d * h.t, h.n, d, solids[h.id], true); }
		} else { color = skyColor(d, 1.0); }
	}
	color = min(color, vec3f(40.0));
	textureStore(outTex, id.xy, vec4f(color, far));
}
`,"./shaders/mirror_mix.wgsl":`// Beruhigt die Spiegelungen über Zeit und Nachbarn.
#include "common"
@group(1) @binding(0) var now: texture_2d<f32>;
@group(1) @binding(1) var old: texture_2d<f32>;
@group(1) @binding(2) var motion: texture_2d<f32>;
@group(1) @binding(3) var surfTex: texture_2d<f32>;
@group(1) @binding(4) var depthTex: texture_depth_2d;
@group(1) @binding(5) var outTex: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	let size = vec2i(ceil(F.size.xy * 0.5)); let p = vec2i(id.xy); if (any(p >= size)) { return; }
	let full = min(p * 2, vec2i(F.size.xy) - 1); let g = textureLoad(surfTex, full, 0); let rough = g.z;
	let z = viewZ(textureLoad(depthTex, full, 0)); let n = octDecode(g.xy);
	let uv = (vec2f(p) + 0.5) / vec2f(size);
	let world = worldAt((vec2f(full) + 0.5) * F.size.zw, textureLoad(depthTex, full, 0));
	var bent = 0.0;
	var sum = vec4f(0.0); var total = 0.0; var m1 = vec3f(0.0); var m2 = vec3f(0.0); var count = 0.0;
	let r = select(1, 2, rough > 0.12); let wide = select(1, 2, rough > 0.3);
	for (var y = -r; y <= r; y++) { for (var x = -r; x <= r; x++) {
		let q = clamp(p + vec2i(x, y) * wide, vec2i(0), size - 1); let s = textureLoad(now, q, 0); let f2 = min(q * 2, vec2i(F.size.xy) - 1);
		let sg = textureLoad(surfTex, f2, 0); let sz = viewZ(textureLoad(depthTex, f2, 0));
		let soft = s.rgb / (1.0 + lum(s.rgb));
		let w = exp(-abs(sz - z) / (z * 0.02 + 0.01)) * pow(max(dot(octDecode(sg.xy), n), 0.0), 24.0) * exp(-f32(x * x + y * y) * mix(1.6, 0.18, sat(rough * 2.4)));
		sum += vec4f(soft, s.a) * w; total += w; m1 += soft; m2 += soft * soft; count += 1.0;
		if (rough < 0.3 && abs(x) + abs(y) == 1 && abs(sz - z) < z * 0.03) {
			let side = worldAt((vec2f(f2) + 0.5) * F.size.zw, textureLoad(depthTex, f2, 0)) - world; let d2 = dot(side, side);
			if (d2 > 1e-10) { bent = max(bent, abs(dot(octDecode(sg.xy) - n, side)) / d2); }
		}
	} }
	sum /= max(total, 1e-4); m1 /= count; let dev = sqrt(max(m2 / count - m1 * m1, vec3f(0.0)));
	// Glatte Flächen: Das Spiegelbild bewegt sich so, als läge es hinter der Fläche, je stärker sie gewölbt ist, desto dichter.
	let ray = normalize(world - F.camPos);
	let ghost = F.camPos + ray * (distance(world, F.camPos) + sum.a / (1.0 + 2.0 * bent * sum.a) * (1.0 - sat(rough * 3.0)));
	let c = F.prevViewProjStable * vec4f(ghost, 1.0); let byGhost = toUv(c);
	let bySurface = uv - textureLoad(motion, full, 0).xy;
	let prev = select(bySurface, byGhost, rough < 0.3 && c.w > 0.0);
	var o = sum.rgb; var age = 1.0;
	if (all(prev > vec2f(0.0)) && all(prev < vec2f(1.0)) && (F.flags & 1u) == 0u) {
		let h = textureSampleLevel(old, sClamp, prev, 0.0); let hs = h.rgb / (1.0 + lum(h.rgb));
		let box = dev * mix(1.4, 2.6, sat(rough * 2.0)) + 0.01; let held = clamp(hs, m1 - box, m1 + box);
		age = min(h.a + 1.0, mix(8.0, 22.0, sat(rough * 3.0)));
		o = mix(held, o, 1.0 / age);
	}
	textureStore(outTex, p, vec4f(o / max(1.0 - lum(o), 0.02), age));
}
`,"./shaders/noise3d.wgsl":`// Räumliches Rauschen für Feuer, Dunst und ausgefranste Ränder, nahtlos wiederholt.
@group(0) @binding(0) var dst: texture_storage_3d<rgba8unorm, write>;
fn h3(p: vec3i, n: i32) -> vec3f {
	let q = vec3u(((p % n) + n) % n);
	var s = vec3u(q.x * 1597334677u, q.y * 3812015801u, q.z * 2798796415u);
	let m = s.x ^ s.y ^ s.z;
	return vec3f(f32((m * 1597334677u) >> 8u), f32((m * 3812015801u) >> 8u), f32((m * 2798796415u) >> 8u)) / 16777216.0;
}
fn grad(p: vec3f, n: i32) -> f32 {
	let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
	var r = 0.0;
	for (var z = 0; z < 2; z++) { for (var y = 0; y < 2; y++) { for (var x = 0; x < 2; x++) {
		let o = vec3i(x, y, z); let g = normalize(h3(i + o, n) * 2.0 - 1.0);
		let w = mix(1.0 - u, u, vec3f(o));
		r += w.x * w.y * w.z * dot(g, f - vec3f(o));
	} } }
	return clamp(r * 0.8 + 0.5, 0.0, 1.0);
}
fn worley(p: vec3f, n: i32) -> f32 {
	let i = vec3i(floor(p)); let f = fract(p); var d = 9.0;
	for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
		let o = vec3i(x, y, z); d = min(d, length(vec3f(o) + h3(i + o, n) - f));
	} } }
	return clamp(1.0 - d, 0.0, 1.0);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
	let d = textureDimensions(dst); if (any(id >= d)) { return; }
	let p = (vec3f(id) + 0.5) / vec3f(d);
	let a = grad(p * 4.0, 4) * 0.55 + grad(p * 8.0, 8) * 0.28 + grad(p * 16.0, 16) * 0.17;
	let b = worley(p * 4.0, 4) * 0.6 + worley(p * 8.0, 8) * 0.28 + worley(p * 16.0, 16) * 0.12;
	let c = grad(p * 16.0 + 0.5, 16) * 0.6 + grad(p * 32.0, 32) * 0.4;
	let e = worley(p * 12.0, 12) * 0.65 + worley(p * 24.0, 24) * 0.35;
	textureStore(dst, id, vec4f(a, b, c, e));
}
`,"./shaders/pane.wgsl":`#include "forward"
#include "views"
// Scheiben: 0 klares Glas, 1 beschlagen und verzerrt, 2 Blick nach draußen. Draußen ist 0 bis 3 die See zu einer Zeit, 10 bis 13 das Deck (views.wgsl).
struct Pane { at: vec4f, right: vec4f, up: vec4f, info: vec4f }   // Mitte+Art, halbe Achsen, Form+Werte
@group(2) @binding(5) var<storage, read> panes: array<Pane>;
struct Out { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) q: vec2f, @location(2) @interpolate(flat) k: u32 }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) k: u32) -> Out {
	let p = panes[k]; let c = vec2f(f32(v & 1u) * 2.0 - 1.0, f32(v >> 1u) * 2.0 - 1.0); var o: Out; o.q = c; o.k = k;
	o.world = p.at.xyz + p.right.xyz * c.x + p.up.xyz * c.y; o.pos = F.viewProj * vec4f(o.world, 1.0); return o;
}
/// Meer, Werft, Eis oder Tiefe, gesehen durch ein Bullauge.
fn outside(kind: f32, ro: vec3f, d: vec3f) -> vec3f {
	var c = skyOf(kind, d, 1.0); let sway = F.sky.w;
	if (kind < 0.5) {
		// Werft: Kräne mit Lampen vor dem Dunst, Regen
		for (var i = 0; i < 4; i++) {
			let fi = f32(i); let depth = 26.0 + fi * 17.0; let p = d / max(length(d.xz), 0.1) * depth; let a = atan2(d.x, -d.z) * depth;
			let cell = floor(a / 15.0 + fi * 0.37); let x = (a / 15.0 + fi * 0.37 - cell - 0.5) * 15.0; let hgt = 13.0 + 9.0 * hash21(vec2f(cell, fi)); let y = p.y + 4.0;
			let mast = step(abs(x), 0.55) * step(y, hgt) * (0.45 + 0.55 * step(0.5, fract(y * 0.5 + x))); let arm = step(abs(y - hgt + abs(x) * 0.10), 0.45) * step(abs(x - 2.5), 6.0);
			let cov = max(mast, arm); c = mix(c, vec3f(0.006, 0.006, 0.009) + vec3f(0.05, 0.03, 0.016) * fi * 0.3, cov);
			let l = length(vec2f(x - 8.0, y - hgt + 1.2)); c += vec3f(1.0, 0.62, 0.28) * (exp(-l * 1.6) * 2.4 + exp(-l * 0.33) * 0.10);
		}
		let rain = textureSampleLevel(noise3d, sWrap, vec3f(d.x * 9.0 + d.y * 0.6, d.y * 0.7 + F.time * 1.9, 0.3), 0.0).z; c += vec3f(0.10, 0.08, 0.06) * smoothstep(0.66, 0.9, rain);
	} else if (kind < 1.5) {
		// Sturmsee: Züge von Dünung, jeder halb so weit weg wie der vor ihm. Die nahen heben sich bis über den Horizont
		let dy = d.y + sway * d.x; let a = atan2(d.z, abs(d.x)) + 0.3 * d.x; let lift = sqrt(dy * dy + 0.0009); c = skyOf(kind, vec3f(d.x, lift, d.z), 1.0) * (0.34 + 0.4 * exp(-lift * 16.0)); let air = c;
		for (var i = 0; i < 6; i++) {
			let fi = f32(i); let far = 420.0 * exp2(-fi); let s = a * far;
			let n = textureSampleLevel(noise3d, sWrap, vec3f(s * 0.0075 + fi * 0.37, fi * 0.21, F.time * 0.03), 0.0); let m = textureSampleLevel(noise3d, sWrap, vec3f(s * 0.05 - F.time * 0.05, fi * 0.33 + F.time * 0.04, 0.6), 0.0);
			let top = (-4.5 + (n.x - 0.5) * 19.0 + 4.4 * sin(F.time * 0.55 + fi * 2.1 + s * 0.016) + (m.x - 0.5) * 2.6) / far; let below = (top - dy) * far; let on = smoothstep(-0.0012, 0.0012, top - dy);
			let foam = textureSampleLevel(noise3d, sWrap, vec3f(s * 0.16 + n.y * 0.6, below * 0.34 - F.time * 0.06, fi * 0.27), 0.0); let crest = exp(-max(below, 0.0) * 2.6) * smoothstep(0.52, 0.66, m.x) * (0.4 + foam.w) + 0.22 * exp(-max(below, 0.0) * 0.35) * smoothstep(0.62, 0.80, foam.z);
			let face = mix(vec3f(0.006, 0.014, 0.018), vec3f(0.026, 0.056, 0.062), exp(-max(below, 0.0) * 0.30)) * (0.7 + 0.6 * foam.x) + vec3f(0.30, 0.35, 0.37) * crest * 0.55;
			c = mix(c, mix(air, face, exp(-far * 0.0021)), on);
		}
		let drop = textureSampleLevel(noise3d, sWrap, vec3f(d.x * 7.0, d.y * 1.1 + F.time * 1.4, 0.7), 0.0).z; c += vec3f(0.12, 0.14, 0.16) * smoothstep(0.68, 0.9, drop);
	} else if (kind < 2.5) {
		// Das Polarlicht steht hoch, durch ein Bullauge sähe man es sonst kaum
		if (d.y > 0.0) { c = vec3f(0.004, 0.008, 0.016) + aurora(normalize(vec3f(d.x, d.y * 2.4 + 0.04, d.z)), F.time, 1.0) * 0.45 + stars(normalize(vec3f(d.x, d.y + 0.08, d.z))) * 0.8; }
		if (d.y < 0.0) {
			let dist = 6.0 / max(-d.y, 0.004); let p = d.xz * dist; let n = textureSampleLevel(noise3d, sWrap, vec3f(p * 0.018, 0.2), 0.0); let ridge = pow(1.0 - abs(n.x * 2.0 - 1.0), 12.0);
			let snow = vec3f(0.026, 0.044, 0.060) * (0.5 + n.y) + aurora(vec3f(d.x, abs(d.y) + 0.15, d.z), F.time, 0.0) * 0.25; c = mix(snow * (1.0 - ridge * 0.5) + ridge * vec3f(0.02, 0.05, 0.06), c, 1.0 - exp(-9.0 / dist * 3.0));
		}
	} else {
		// Tiefe: Oben ist noch ein Rest Tag. Davor zieht etwas Großes vorbei, an seiner Seite läuft Licht entlang.
		c = mix(vec3f(0.0006, 0.0035, 0.0055), vec3f(0.010, 0.085, 0.098), pow(sat(d.y * 0.5 + 0.56), 3.5));
		let big = textureSampleLevel(noise3d, sWrap, vec3f(d.x * 0.35 - F.time * 0.004, d.y * 0.9, 0.4), 0.0); c *= 0.75 + 0.6 * big.x;
		let way = (fract(F.time / 48.0 + 0.3) * 2.0 - 1.0) * 1.5; let q0 = vec2f(atan2(d.x, -d.z) - way, d.y + 0.05 + 0.04 * sin(F.time * 0.13));
		let y = q0.y + 0.035 * sin(q0.x * 4.0 - F.time * 0.45); let along = q0.x / 0.72; let girth = 0.20 * sqrt(sat(1.0 - along * along)) * (0.62 + 0.38 * smoothstep(-1.0, 0.5, along)) + 0.012 * big.y;
		let skin = smoothstep(0.03, -0.03, abs(y) - girth) * step(abs(along), 1.0); c *= 1.0 - 0.86 * skin;
		let spot = vec2f(q0.x * 26.0, (y + 0.03) * 26.0); let pulse = pow(0.5 + 0.5 * sin(F.time * 1.1 - floor(spot.x) * 0.42), 5.0);
		c += vec3f(0.05, 0.62, 0.55) * skin * (smoothstep(0.30, 0.06, length(vec2f(fract(spot.x) - 0.5, spot.y))) * (0.08 + 1.1 * pulse) + 0.03 * pulse * exp(-abs(spot.y) * 0.9));
		for (var i = 1; i < 4; i++) { let s = f32(i) * 9.0; let q = vec3f(d.x, d.y - F.time * 0.012 / f32(i), d.z) * s; let cell = floor(q); let hh = hash31(cell + f32(i) * 7.0); let l = length(fract(q) - 0.5); c += vec3f(0.06, 0.28, 0.27) * step(0.90, hh) * smoothstep(0.10, 0.0, l) * 0.35; }
	}
	return c;
}
/// Im Glas spiegeln sich nur die groben Körper, und deren Kanten standen als blasse Kästen vor der See. Mit Streuung bleiben weiche Schatten davon.
fn smear(r: vec3f, n: vec3f) -> vec3f {
	let u = rnd2(); let z = u.x * 2.0 - 1.0; let s = sqrt(1.0 - z * z); var o = r + vec3f(s * cos(u.y * TAU), s * sin(u.y * TAU), z) * 0.55;
	o += n * max(0.05 - dot(o, n), 0.0); return normalize(o);
}
fn glass(v: Out) -> vec4f {
	let p = panes[v.k]; let round = p.info.x > 0.5; if (round && dot(v.q, v.q) > 1.0) { discard; }
	let uv = v.pos.xy * F.size.zw; let rd = normalize(v.world - F.camPos); var n = normalize(cross(p.right.xyz, p.up.xyz)); if (dot(n, rd) > 0.0) { n = -n; }
	let z = dot(v.world - F.camPos, F.camFwd); let fog = hazeAt(uv, z); let kind = p.at.w;
	let t = v.q * vec2f(length(p.right.xyz), length(p.up.xyz)); let dirt = textureSampleLevel(masks, sWrap, t * 0.6, 0, 0.0); let frost = textureSampleLevel(masks, sWrap, t * 1.1, 2, 0.0);
	let rim = select(max(abs(v.q.x), abs(v.q.y)), length(v.q), round);
	if (kind > 1.5) {
		let isDeck = p.info.y > 9.5; let time = select(p.info.y, p.info.y - 10.0, isDeck); var c: vec3f;
		if (isDeck) { c = shipView(i32(time + 0.5), F.camPos - p.at.xyz, rd, t, v.pos.xy); } else { c = outside(time, F.camPos, rd); }
		c *= p.info.z;
		c = mix(c, c * 0.55 + vec3f(0.004), smoothstep(0.55, 0.9, dirt.g + rim * 0.25) * 0.7);
		if (time > 1.5 && time < 2.5) { c = mix(c, vec3f(0.20, 0.27, 0.32) * (0.06 + lum(c) * 2.0), smoothstep(0.75, 1.05, rim * 0.75 + frost.r * 0.5)); }
		let f = 0.04 + 0.96 * pow(1.0 - abs(dot(n, rd)), 5.0); seedWith(u32(v.pos.x), u32(v.pos.y), F.frame); let r = smear(reflect(rd, n), n); var h: Hit;
		if (trace(v.world + n * 0.03, r, 30.0, false, &h) && (solids[h.id].info & SOLID_LAMP) == 0u) { c += shadeHit(v.world + n * 0.03 + r * h.t, h.n, r, solids[h.id], true) * f; }
		return vec4f(c * fog.a + fog.rgb, 1.0);
	}
	let wave = textureSampleLevel(noise3d, sWrap, vec3f(t * 1.3, 0.2), 0.0).xz - 0.5; let clear = p.info.y;
	// Was dicht hinter der Scheibe liegt, verzieht sie nicht, sonst werden die Rahmen wellig
	let behind = 1.0 - z / max(sceneZ(uv * F.size.xy), z + 0.001);
	var shift = wave * (0.05 * (1.0 - clear) + 0.004) * min(1.0, 1.7 / z) * behind; if (sceneZ((uv + shift) * F.size.xy) < z) { shift = vec2f(0.0); }
	let level = (1.0 - clear) * 4.4 * (0.55 + 0.6 * frost.r) * min(1.0, 0.35 + 2.5 / z); let suv = uv + shift;
	var bg = vec3f(0.0); let wide = exp2(level) * F.size.zw * 0.55;
	for (var i = 0; i < 5; i++) { bg += textureSampleLevel(sceneTex, sClamp, suv + vogel(i, 5, 1.3) * wide, level).rgb; } bg /= 5.0;
	let amb = indirect(v.world, n, -rd) / PI;
	let cold = eraAt(v.world, 1u, 0.5).w.z;
	let ice = smoothstep(0.62, 0.95, frost.r * 0.55 + rim * 0.5) * (1.0 - clear * 0.45) * mix(0.25, 1.0, cold); var c = mix(bg * mix(vec3f(0.72, 0.84, 0.84), vec3f(0.90, 0.96, 0.95), clear), amb * vec3f(0.62, 0.70, 0.74), ice * 0.72 + (1.0 - clear) * 0.10);
	c = mix(c, amb * 0.18, smoothstep(0.62, 0.95, dirt.g + rim * 0.12) * 0.4 * (1.0 - smoothstep(0.88, 0.95, clear) * 0.7));
	let f = 0.04 + 0.96 * pow(1.0 - abs(dot(n, rd)), 5.0); seedWith(u32(v.pos.x), u32(v.pos.y), F.frame); let r = smear(reflect(rd, n), n); var h: Hit;
	// Lampen sind in den groben Körpern nur Kästchen, die würden im Glas als Quadrate stehen
	var m = vec3f(0.0); if (trace(v.world + n * 0.03, r, 30.0, false, &h)) { if ((solids[h.id].info & SOLID_LAMP) != 0u) { m = amb; } else { m = shadeHit(v.world + n * 0.03 + r * h.t, h.n, r, solids[h.id], true); } }
	c = c * (1.0 - f) + m * f * (1.0 - ice * 0.8);
	return vec4f(mix(c, c * fog.a + fog.rgb, 0.5), 1.0);
}
struct Seen { @location(0) color: vec4f, @location(1) motion: vec4f }
/// Der Blick nach draußen liegt weit hinter dem Blech, das an dieser Stelle steht, und bewegt sich anders.
/// Ohne eigene Bewegung fand die Zeitglättung ihn beim Gehen nicht wieder, und alle seine Kanten wurden zackig.
@fragment fn fs(v: Out) -> Seen {
	var o: Seen; o.color = glass(v); o.motion = vec4f(0.0);
	if (panes[v.k].at.w > 1.5) {
		let c = F.prevViewProjStable * vec4f(F.camPos + normalize(v.world - F.camPos) * viewFar, 1.0);
		o.motion = vec4f((v.pos.xy - F.jitter.xy) * F.size.zw - toUv(c), 0.0, 1.0);
	}
	return o;
}
`,"./shaders/scene.wgsl":`// Was das Licht von der Welt weiß: Lampen, Schattenkarten, grobe Körper für Strahlen und die Lichtsonden.
#include "instance"

struct Node { lo: vec3f, skip: u32, hi: vec3f, leaf: u32 }
struct Solid { at: vec3f, info: u32, half: vec3f, tint: u32, rot: vec4f }
const SOLID_SPHERE = 256u;
const SOLID_TURNED = 512u;
const SOLID_LAMP = 1024u;

struct Light {
	at: vec3f, reach: f32,
	color: vec3f, size: f32,
	dir: vec3f, cosOuter: f32,
	axis: vec3f, cosInner: f32,   // axis: halbe Länge einer Röhre
	layer: i32, haze: f32, far: f32, sun: f32,
}
struct ShadowView { viewProj: mat4x4f, at: vec4f, info: vec4f, on: vec4f, pad: array<vec4f, 9> }   // info: Breite eines Punkts bei 1 m, Tiefenzugabe, Ende, Art

@group(1) @binding(0) var<storage, read> nodes: array<Node>;
@group(1) @binding(1) var<storage, read> solids: array<Solid>;
@group(1) @binding(2) var<storage, read> materials: array<Material>;
@group(1) @binding(3) var<storage, read> lights: array<Light>;
@group(1) @binding(4) var<storage, read> shadowViews: array<ShadowView>;
@group(1) @binding(5) var irradiance: texture_2d<f32>;
@group(1) @binding(6) var distances: texture_2d<f32>;
@group(1) @binding(7) var shadowMaps: texture_depth_2d_array;

// --- Himmel ---

/// Sterne: viele schwache und wenige helle, jeder kaum größer als ein Bildpunkt. Dazu die Milchstraße.
fn stars(d: vec3f) -> vec3f {
	let pixel = 2.0 * F.tanY * F.size.w;
	let lane = dot(d, normalize(vec3f(0.62, 0.42, -0.66)));
	let band = exp(-lane * lane * 34.0);
	let dust = textureSampleLevel(noise3d, sWrap, d * 0.62 + 0.2, 0.0); let veil = textureSampleLevel(noise3d, sWrap, d * 1.9 + dust.xyz * 0.2, 0.0);
	var c = vec3f(0.50, 0.58, 0.78) * band * smoothstep(0.34, 0.74, dust.x * 0.6 + veil.x * 0.4) * (1.0 - 0.75 * smoothstep(0.50, 0.66, veil.z) * exp(-lane * lane * 160.0)) * 0.030;
	for (var i = 0; i < 2; i++) {
		let bright = i == 1;
		let q = d * select(210.0, 74.0, bright); let cell = floor(q);
		let h = hash31(cell + select(0.0, 31.0, bright));
		if (h > select(0.020 + 0.085 * band, 0.014, bright)) { continue; }
		let r = vec3f(hash31(cell + 3.1), hash31(cell + 7.7), hash31(cell + 11.3));
		let x = distance(d, normalize(cell + 0.25 + 0.5 * r)) / (pixel * select(0.56, 0.66 + 0.42 * r.y * r.y, bright));
		let power = select(0.16 + 0.42 * r.y * r.y, 0.60 + 4.6 * pow(r.y, 5.0), bright);
		// Die hellen flimmern ein wenig, umso mehr, je tiefer sie stehen
		let blink = 1.0 - select(0.0, 0.34, bright) * (1.0 - 0.6 * sat(d.y * 1.6)) * (0.5 + 0.5 * sin(F.time * (3.0 + 5.0 * r.x) + r.z * 60.0));
		c += mix(vec3f(1.0, 0.80, 0.62), vec3f(0.66, 0.82, 1.0), sat(r.x * 1.5 - 0.1)) * exp(-x * x * 1.1) * power * blink;
	}
	return c * smoothstep(0.02, 0.16, d.y);
}
/// Polarlicht: dünne, gefaltete Vorhänge. Der Blick geht in Stufen durch ihre Höhe, deshalb stehen die Strahlen senkrecht am Himmel.
/// Unten endet das Licht scharf, nach oben läuft es aus. fine 0: nur der weiche Schein, für Streulicht.
fn aurora(d: vec3f, t: f32, fine: f32) -> vec3f {
	if (d.y < 0.02) { return vec3f(0.0); }
	let base = d.xz / (d.y + 0.11);
	let steps = select(7, 30, fine > 0.5);
	let shift = fract(hash21(floor(d.xz * 4096.0) + d.y * 911.0) + f32(F.frame % 16u) * 0.618);
	var c = vec3f(0.0);
	for (var i = 0; i < steps; i++) {
		let u = (f32(i) + select(0.5, shift, fine > 0.5)) / f32(steps);
		let h = 1.0 + 0.95 * u * u + 0.16 * u;
		let p = base * h;
		// Große Bögen, darin kleinere Falten, die langsam wandern
		let w = textureSampleLevel(noise3d, sWrap, vec3f(p.x * 0.030 + 0.31, p.y * 0.030 + t * 0.0009, t * 0.0016), 0.0);
		let v = textureSampleLevel(noise3d, sWrap, vec3f(p.y * 0.085 - t * 0.0021, p.x * 0.085, 0.4 + t * 0.0031), 0.0);
		let s = p.x * 0.30 - p.y * 0.06 + 1.0 * sin(p.y * 0.36 + 2.5 + t * 0.006) + (w.x - 0.5) * 2.4 + (v.x - 0.5) * 0.9;
		let k = floor(s); let f = fract(s) - 0.5;
		// Nicht jeder Vorhang ist gleich hell
		let own = 0.16 + 0.84 * fract(sin(k * 12.9898 + 4.1) * 43758.5453);
		let wide = select(0.16, 0.030 + 0.016 * length(base), fine > 0.5);
		let x = f / wide;
		let sheet = exp(-x * x) + 0.10 * exp(-abs(f) * 7.0);
		if (sheet < 0.004) { continue; }
		// Strahlen entlang des Vorhangs, ein jeder verschieden hoch
		let along = p.y * 0.62 - p.x * 0.24;
		let ray = textureSampleLevel(noise3d, sWrap, vec3f(along * 0.92, k * 0.37, t * 0.007), 0.0);
		let lines = mix(0.16, 1.25, smoothstep(0.36, 0.66, ray.x * 0.35 + ray.z * 0.65));
		let patches = smoothstep(0.30, 0.66, w.z * 0.6 + v.z * 0.4);
		let tall = exp(-u * (2.6 + 4.2 * ray.x)) * smoothstep(0.0, 0.03, u);
		let hue = mix(mix(vec3f(0.16, 1.0, 0.42), vec3f(0.10, 0.62, 0.52), smoothstep(0.1, 0.45, u)), vec3f(0.52, 0.14, 0.62), smoothstep(0.34, 0.85, u));
		c += (hue + vec3f(0.85, 0.10, 0.42) * smoothstep(0.10, 0.02, u) * 0.45) * sheet * mix(1.0, lines, fine) * patches * own * tall;
	}
	return c * smoothstep(0.02, 0.17, d.y) * (1.15 / (0.35 + d.y)) * (7.2 / f32(steps)) * select(0.24, 1.0, fine > 0.5);
}
/// Der Himmel zu einer Zeit: 0 Werft bei Nacht, 1 Sturm in der Dämmerung, 2 Polarnacht, 3 tiefes Wasser, 4 ruhiger Morgen.
fn skyOf(kind: f32, d: vec3f, sharp: f32) -> vec3f {
	let up = d.y;
	if (kind < 0.5) {
		let haze = exp(-max(up, 0.0) * 5.0);
		return vec3f(0.012, 0.014, 0.022) + vec3f(0.11, 0.065, 0.032) * haze;
	}
	if (kind < 1.5) {
		// Zwei Wolkenlagen, die verschieden schnell jagen
		let q = d.xz / (abs(up) + 0.22);
		let n = textureSampleLevel(noise3d, sWrap, vec3f(q * 0.09 + vec2f(0.004, 0.013) * F.time, F.time * 0.004), 0.0);
		let o = textureSampleLevel(noise3d, sWrap, vec3f(q * 0.21 + vec2f(0.007, 0.030) * F.time + n.xy * 0.12, F.time * 0.006 + 0.4), 0.0);
		let cloud = smoothstep(0.36, 0.66, n.x * 0.62 + o.x * 0.38);
		let glow = exp(-abs(up) * 7.0);
		var c = mix(vec3f(0.085, 0.115, 0.15), vec3f(0.014, 0.021, 0.034), cloud) + vec3f(0.10, 0.11, 0.10) * glow;
		c += vec3f(0.6, 0.75, 1.0) * F.sky.z * (0.3 + cloud);
		return select(c, vec3f(0.012, 0.022, 0.030) + 0.25 * glow * vec3f(0.10, 0.11, 0.10), up < 0.0);
	}
	if (kind < 2.5) {
		let m0 = normalize(vec3f(0.35, 0.42, -0.84)); let moon = dot(d, m0);
		let haze = exp(-max(up, 0.0) * 8.0);
		// Klare, tiefe Nacht. Über dem Eis ein heller Streif, auf der Seite des Mondes stärker
		var c = mix(vec3f(0.0020, 0.0048, 0.0135), vec3f(0.0066, 0.0160, 0.0340), exp(-max(up, 0.0) * 2.6));
		c += vec3f(0.016, 0.031, 0.048) * haze * (0.55 + 0.75 * smoothstep(-0.2, 1.0, moon));
		c += aurora(d, F.time, sharp) * mix(0.085, 0.40, sharp);
		if (sharp > 0.0) { c += stars(d) * sharp * 0.85; }
		// Eiskristalle in der Luft legen einen Ring um den Mond, 22 Grad weit, innen scharf und außen weich
		let ring = acos(clamp(moon, -1.0, 1.0)) - 0.379;
		c += vec3f(0.72, 0.84, 1.0) * select(exp(ring * 110.0), exp(-ring * 15.0), ring > 0.0) * 0.0135 * smoothstep(0.0, 0.25, up) * (0.75 + 0.5 * d.y);
		// Es blitzt hinter der Brücke, dort steht der Sturm
		c += vec3f(0.55, 0.70, 1.0) * F.sky.z * smoothstep(0.35, 1.0, -d.z) * exp(-max(up, 0.0) * 4.5) * 0.30;
		// Der Mond ist eine Kugel: Das Licht kommt von rechts oben, links läuft er in den Schatten
		if (sharp > 0.0 && moon > 0.9995) {
			let mx = normalize(cross(vec3f(0.0, 1.0, 0.0), m0)); let my = cross(m0, mx);
			let q = vec2f(dot(d, mx), dot(d, my)) / 0.0185; let r2 = dot(q, q);
			let ball = vec3f(q, sqrt(max(1.0 - r2, 0.0)));
			let mare = smoothstep(0.44, 0.60, textureSampleLevel(noise3d, sWrap, ball * 0.34 + vec3f(0.13, 0.62, 0.41), 0.0).x);
			let rays = textureSampleLevel(noise3d, sWrap, ball * 1.6, 0.0).z;
			let day = smoothstep(-0.12, 0.34, dot(ball, normalize(vec3f(-0.34, 0.20, 0.92))));
			let face = mix(1.0, 0.42, mare) * (0.82 + 0.36 * rays) * (0.72 + 0.28 * ball.z);
			c = mix(c, vec3f(0.92, 0.93, 0.90) * (face * day * 2.1 + 0.012), smoothstep(1.0, 0.94, r2) * sharp);
		}
		c += vec3f(0.74, 0.85, 1.0) * (pow(max(moon, 0.0), 900.0) * 0.16 + pow(max(moon, 0.0), 70.0) * 0.026 + pow(max(moon, 0.0), 9.0) * 0.006);
		// Als Streulicht etwas schwächer, damit der Mond Schatten wirft, die man sieht
		return mix(c, vec3f(0.020, 0.038, 0.062), smoothstep(-0.005, -0.06, up)) * mix(0.70, 1.0, sharp);
	}
	if (kind > 3.5) {
		// Die Sonne steht eine Handbreit über dem Wasser, Wolkenbänke fangen ihr Licht von unten.
		let m = max(dot(d, normalize(vec3f(-0.72, 0.13, 0.69))), 0.0);
		let low = exp(-max(up, 0.0) * 5.5); let near = m * m * m;
		var c = mix(vec3f(0.040, 0.085, 0.19), vec3f(0.21, 0.19, 0.24), low);
		c = mix(c, vec3f(0.80, 0.37, 0.16), low * near * 0.9);
		let q = d.xz / (abs(up) + 0.12);
		let n = textureSampleLevel(noise3d, sWrap, vec3f(q.x * 0.10 + F.time * 0.0010, q.y * 0.20, 0.35), 0.0);
		let bank = smoothstep(0.44, 0.66, n.x * 0.6 + n.y * 0.4) * smoothstep(0.02, 0.12, up);
		c = mix(c, mix(vec3f(0.085, 0.085, 0.14), vec3f(1.15, 0.50, 0.27), sat(near * 0.95 + 0.06)), bank * 0.72);
		c += vec3f(1.0, 0.56, 0.24) * (pow(m, 24.0) * 0.28 + pow(m, 400.0) * 1.4);
		c += vec3f(1.0, 0.74, 0.45) * smoothstep(0.99965, 0.9998, m) * 26.0 * sharp;
		return mix(c, vec3f(0.050, 0.060, 0.076), 0.8 * smoothstep(-0.012, -0.10, up));
	}
	let deep = smoothstep(-1.0, 1.0, up);
	return mix(vec3f(0.001, 0.004, 0.006), vec3f(0.008, 0.045, 0.055), deep * deep);
}
fn skyColor(d: vec3f, sharp: f32) -> vec3f {
	// Zieht der Sturm auf, verschwinden Mond und Sterne zuerst
	let calm = sharp * sat(1.0 - F.hand.z * 1.8);
	var c = skyOf(F.sky.x, d, calm);
	if (F.hand.z > 0.001) { c = mix(c, skyOf(1.0, d, sharp), F.hand.z); }
	if (F.dryHi.w > 0.001) { c = mix(c, skyOf(4.0, d, sharp), F.dryHi.w); }
	return c * F.sky.y;
}

// --- Strahlen ---

struct Hit { t: f32, n: vec3f, id: u32, inside: bool }

fn hitSolid(s: Solid, ro: vec3f, rd: vec3f, tMax: f32, h: ptr<function, Hit>) -> bool {
	var o = ro - s.at; var d = rd;
	if ((s.info & SOLID_SPHERE) != 0u) {
		let b = dot(o, d); let c = dot(o, o) - s.half.x * s.half.x; let q = b * b - c;
		if (q < 0.0) { return false; }
		let t = -b - sqrt(q);
		if (t < 0.0 || t > tMax) { return false; }
		(*h).t = t; (*h).n = (o + d * t) / s.half.x; (*h).inside = false;
		return true;
	}
	let isTurned = (s.info & SOLID_TURNED) != 0u;
	if (isTurned) { let q = vec4f(-s.rot.xyz, s.rot.w); o = qRot(q, o); d = qRot(q, d); }
	let inv = 1.0 / select(d, vec3f(1e-7), abs(d) < vec3f(1e-7));
	let a = (-s.half - o) * inv; let b = (s.half - o) * inv;
	let lo = min(a, b); let hi = max(a, b);
	let t0 = max(lo.x, max(lo.y, lo.z)); let t1 = min(hi.x, min(hi.y, hi.z));
	if (t1 < max(t0, 0.0) || t0 > tMax) { return false; }
	if (t0 < 0.0) { (*h).t = 0.0; (*h).inside = true; (*h).n = -rd; return true; }
	var n = -sign(d) * step(vec3f(t0 - 1e-5), lo);
	if (isTurned) { n = qRot(s.rot, n); }
	(*h).t = t0; (*h).n = normalize(n); (*h).inside = false;
	return true;
}

/// Läuft ohne Stapel durch den Baum: Jeder Knoten weiß, wohin es geht, wenn er verfehlt wird.
fn walk(ro: vec3f, rd: vec3f, inv: vec3f, first: u32, end: u32, anyHit: bool, best: ptr<function, Hit>) -> bool {
	var i = first; var found = false;
	while (i < end) {
		let n = nodes[i];
		let a = (n.lo - ro) * inv; let b = (n.hi - ro) * inv;
		let lo = min(a, b); let hi = max(a, b);
		if (min(hi.x, min(hi.y, min(hi.z, (*best).t))) < max(lo.x, max(lo.y, max(lo.z, 0.0)))) { i = n.skip; continue; }
		let count = n.leaf >> 24u;
		if (count > 0u) {
			let start = n.leaf & 0xffffffu;
			for (var k = start; k < start + count; k++) {
				var h: Hit;
				if (hitSolid(solids[k], ro, rd, (*best).t, &h)) {
					h.id = k; *best = h; found = true;
					if (anyHit) { return true; }
				}
			}
			i = n.skip;
		} else { i++; }
	}
	return found;
}
fn trace(ro: vec3f, rd: vec3f, tMax: f32, anyHit: bool, h: ptr<function, Hit>) -> bool {
	let inv = 1.0 / select(rd, vec3f(1e-7), abs(rd) < vec3f(1e-7));
	(*h).t = tMax;
	var found = walk(ro, rd, inv, 0u, F.rt.x, anyHit, h);
	if (found && anyHit) { return true; }
	if (F.rt.z > F.rt.y) { found = walk(ro, rd, inv, F.rt.y, F.rt.z, anyHit, h) || found; }
	return found;
}

// --- Lampen ---

struct Beam { to: vec3f, dist: f32, color: vec3f }

/// Was von einer Lampe an diesem Ort ankommt, ohne Schatten.
fn beam(l: Light, p: vec3f) -> Beam {
	var b: Beam;
	if (l.sun > 0.5) { b.to = -l.dir; b.dist = 1e4; b.color = l.color; return b; }
	var at = l.at;
	let along = dot(l.axis, l.axis);
	if (along > 0.0) { at += l.axis * clamp(dot(p - l.at, l.axis) / along, -1.0, 1.0); }
	let v = at - p; let d2 = dot(v, v); let d = sqrt(d2);
	b.to = v / max(d, 1e-4); b.dist = d;
	let w = sat(1.0 - pow(d / l.reach, 4.0));
	var f = w * w / (d2 + l.size * l.size + 0.01);
	if (l.cosOuter > -0.99) { let c = smoothstep(l.cosOuter, l.cosInner, dot(-b.to, l.dir)); f *= c * c; }
	b.color = l.color * f;
	return b;
}

fn vogel(i: i32, n: i32, turn: f32) -> vec2f {
	let r = sqrt((f32(i) + 0.5) / f32(n)); let a = f32(i) * 2.39996323 + turn;
	return vec2f(cos(a), sin(a)) * r;
}

/// Anteil des Lichts, der nicht verdeckt ist. Weiter weg vom Hindernis wird der Rand weicher.
fn shadow(l: Light, p: vec3f, n: vec3f, spin: f32, taps: i32) -> f32 {
	if (l.layer < 0) { return select(1.0, 0.0, l.layer < -1); }
	var layer = l.layer;
	var s = shadowViews[layer];
	let isSun = s.info.w > 0.5;
	let away = select(distance(p, s.at.xyz), 1.0, isSun);
	var c = s.viewProj * vec4f(p + n * (s.info.x * away * 2.3 + 0.004), 1.0);
	if (c.w <= 0.0) { return 0.0; }
	if (isSun && l.far >= 0.0 && any(abs(c.xy) > vec2f(0.90 + 0.08 * fract(spin * 1.7)))) {
		// Mond und Sonne haben eine zweite Karte für alles, was weiter weg liegt. Der Übergang ist gestreut, damit keine Naht bleibt
		layer = i32(l.far); s = shadowViews[layer];
		c = s.viewProj * vec4f(p + n * (s.info.x * 1.6), 1.0);
	}
	let ndc = c.xyz / c.w;
	if (any(abs(ndc.xy) > vec2f(1.0)) || ndc.z > 1.0) { return select(0.0, 1.0, isSun); }
	let uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
	let z = ndc.z + s.info.y * select(1.0 / max(away, 0.3), 1.0, isSun);
	let size = vec2f(textureDimensions(shadowMaps));
	// Schmaler als gut zwei Punkte der Karte, und ihr Raster zeichnet sich als Sägezahn an der Wand ab
	let least = 2.4 / size.x;
	var wide = least;
	if (taps > 4) {
		// Hindernisse suchen und aus ihrem Abstand die Breite des Halbschattens bestimmen.
		let look = clamp(l.size * s.info.z / max(away, 0.5) * 0.5, 2.0 / size.x, 0.022);
		var sum = 0.0; var hits = 0.0;
		for (var i = 0; i < 5; i++) {
			let at = vec2i((uv + vogel(i, 5, spin) * look) * size);
			let o = textureLoad(shadowMaps, clamp(at, vec2i(0), vec2i(size) - 1), layer, 0);
			if (o > z) { sum += o; hits += 1.0; }
		}
		if (hits > 0.0) {
			let o = sum / hits;
			if (isSun) { wide = clamp((o - z) * 0.35, 1.0 / size.x, 0.006); }
			else {
				// Aus umgekehrter Tiefe wird Abstand: z = k / abstand - c
				let a = s.at.w; let b = l.far; let dz = a * b / (z * (b - a) + a); let dOcc = a * b / (o * (b - a) + a);
				wide = clamp((dz - dOcc) / max(dOcc, 0.1) * l.size * s.info.z / max(dz, 0.2) * 0.5, least, 0.03);
			}
		}
	}
	var lit = 0.0;
	for (var i = 0; i < taps; i++) { lit += textureSampleCompareLevel(shadowMaps, sShadow, uv + vogel(i, taps, spin) * wide, layer, z); }
	return lit / f32(taps) * s.on.x;
}

// --- Lichtsonden ---

const IRR = 8.0;
const DIS = 16.0;

fn probeSlot(cell: vec3i) -> vec3i { let d = vec3i(F.probeDims.xyz); return ((cell % d) + d) % d; }
fn probeAt(cell: vec3i) -> vec3f { return (vec3f(cell) + 0.5) * F.probe.w; }
fn probeTexel(slot: vec3i) -> vec2f { return vec2f(f32(slot.x + slot.y * i32(F.probeDims.x)), f32(slot.z)); }

/// Licht, das von überall her an diesem Ort ankommt.
fn indirect(p: vec3f, n: vec3f, view: vec3f) -> vec3f {
	let step0 = F.probe.w;
	let q = p + n * step0 * 0.16 + view * step0 * 0.10;
	let g = q / step0 - 0.5;
	let base = vec3i(floor(g)); let f = g - floor(g);
	let lo = vec3i(F.probe.xyz);
	let irrSize = vec2f(textureDimensions(irradiance)); let disSize = vec2f(textureDimensions(distances));
	let eN = (octEncode(n) * 0.5 + 0.5) * (IRR - 2.0) + 1.0;
	var sum = vec3f(0.0); var total = 0.0;
	for (var i = 0; i < 8; i++) {
		let o = vec3i(i & 1, (i >> 1) & 1, (i >> 2) & 1);
		let cell = base + o;
		if (any(cell < lo) || any(cell >= lo + vec3i(F.probeDims.xyz))) { continue; }
		let tri = mix(1.0 - f, f, vec3f(o));
		let at = probeAt(cell); let t = probeTexel(probeSlot(cell));
		let toProbe = normalize(at - p);
		let facing = (dot(toProbe, n) + 1.0) * 0.5;
		var w = facing * facing + 0.12;
		let v = q - at; let d = length(v);
		let eD = (octEncode(v / max(d, 1e-4)) * 0.5 + 0.5) * (DIS - 2.0) + 1.0;
		let m = textureSampleLevel(distances, sClamp, (t * DIS + eD) / disSize, 0.0).xy;
		if (d > m.x) {
			let vari = abs(m.y - m.x * m.x) + 0.002 * step0; let k = d - m.x;
			let cheb = vari / (vari + k * k);
			w *= max(cheb * cheb * cheb, 0.0);
		}
		let c = textureSampleLevel(irradiance, sClamp, (t * IRR + eN) / irrSize, 0.0);
		w *= c.a;
		if (w < 0.2) { w *= w * w * 25.0; }
		w = max(w, 1e-6) * (tri.x * tri.y * tri.z + 0.001);
		sum += sqrt(max(c.rgb, vec3f(0.0))) * w; total += w;
	}
	if (total < 1e-7) { return vec3f(0.0); }
	let r = sum / total;
	return r * r;
}

/// So weit liegen die Strahlen am Ziel auseinander. Nur die Sonden setzen das, sie schicken wenige in alle Richtungen.
var<private> gapOfRays: f32 = 0.0;
/// Der leuchtende Saum einer Flut ist eine Handbreit dick. Ein paar Dutzend Strahlen träfen ihn nur ab und zu, und das Licht im Raum flackerte.
/// Für sie ist er so breit wie ihr Abstand und entsprechend schwächer, die Lichtmenge bleibt gleich.
fn seamGlow(p: vec3f, edge: f32) -> f32 {
	let wide = max(gapOfRays, 0.0455);
	if (wide < 0.05 || F.zoneCount == 0u) { return edge * edge; }
	if (isHeld(p)) { return 0.0; }
	var sum = 0.0;
	for (var i = 0u; i < F.zoneCount; i++) {
		let z = F.zones[i]; let d = zoneDist(z, p, false);
		sum = sum * smoothstep(-wide, wide, d) + z.info.w * z.info.w * 0.0455 / wide * exp(-abs(d) / wide);
	}
	return sum;
}

/// Farbe einer getroffenen Fläche, grob, für Spiegelungen und Sonden.
fn shadeHit(p: vec3f, n: vec3f, rd: vec3f, s: Solid, seeLamps: bool) -> vec3f {
	let m = materials[s.info & 255u];
	let era = eraAt(p, (s.info >> 16u) & 3u, 0.5);
	// Streulicht nimmt nur einen Teil der Farbe mit. Mit voller Farbe kippt ein Raum mit roten Fässern ins Orange
	let full = roughColor(m, p, era.w) * unpack4x8unorm(s.tint).rgb * 0.9; let albedo = mix(vec3f(lum(full)), full, 0.55);
	// Eine Lampe wird ausgelost, umso eher, je heller sie hier wäre.
	var total = 0.0; var pick = -1; var chosen: Beam;
	for (var i = 0u; i < F.lightCount; i++) {
		let b = beam(lights[i], p);
		let w = lum(b.color) * max(dot(n, b.to), 0.0);
		if (w <= 1e-5) { continue; }
		total += w;
		if (rnd() * total <= w) { pick = i32(i); chosen = b; }
	}
	var c = vec3f(0.0);
	if (pick >= 0) {
		var h: Hit;
		let start = p + n * 0.02;
		if (!trace(start, chosen.to, min(chosen.dist - lights[pick].size - 0.05, 60.0), true, &h)) {
			c = chosen.color * max(dot(n, chosen.to), 0.0) * total / max(lum(chosen.color) * max(dot(n, chosen.to), 0.0), 1e-5);
		}
	}
	c = (c / PI + indirect(p, n, -rd) / PI) * albedo;
	let isLamp = (s.info & SOLID_LAMP) != 0u;
	if (!isLamp || seeLamps) { c += m.colorA * unpack4x8unorm(s.tint).rgb * m.glow * select(1.0, f32(s.info >> 24u) / 64.0, isLamp); }
	c += vec3f(0.35, 0.75, 1.0) * seamGlow(p, era.edge) * 2.5;
	for (var i = 0u; i < 4u; i++) {
		let b = F.bubbles[i];
		if (b.at.w > 0.0) { c += vec3f(0.35, 0.8, 1.0) * exp(-abs(distance(p, b.at.xyz) - b.at.w) * 9.0) * 0.2 * b.info.w; }
	}
	return c;
}
`,"./shaders/shade.wgsl":`// Wie eine Oberfläche Licht zurückwirft.

/// flesh: 1 auf Haut, thin: wie viel Licht durch sie hindurchscheint.
struct Surface { p: vec3f, n: vec3f, v: vec3f, base: vec3f, rough: f32, metal: f32, flesh: f32, thin: f32 }

fn fresnel(f0: vec3f, c: f32) -> vec3f { let k = pow(1.0 - c, 5.0); return f0 + (max(vec3f(0.0), vec3f(1.0) - f0)) * k; }
fn envBrdf(f0: vec3f, rough: f32, nv: f32) -> vec3f {
	let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
	let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; let ab = vec2f(-1.04, 1.04) * a + r.zw;
	return f0 * ab.x + ab.y;
}
fn reflectance(s: Surface) -> vec3f { return mix(vec3f(0.04 - 0.012 * s.flesh), s.base, s.metal); }
/// Haut: Das Licht läuft unter der Oberfläche weiter, das rote am weitesten. So wird die Schattenkante weich und warm, und dünne Stellen scheinen durch.
fn under(s: Surface, nl: f32) -> vec3f {
	let w = vec3f(0.21, 0.10, 0.06) * s.flesh; let k = (1.0 + w) * (1.0 + w);
	return max(vec3f(nl) + w, vec3f(0.0)) / k + s.thin * sat(0.25 - nl) * vec3f(0.46, 0.11, 0.05);
}

/// Licht einer Lampe auf einer Fläche, ohne Schatten.
fn lit(s: Surface, l: Light, b: Beam) -> vec3f {
	let nl = dot(s.n, b.to);
	if (nl <= -0.21 * s.flesh && s.thin <= 0.0) { return vec3f(0.0); }
	let nv = max(dot(s.n, s.v), 1e-3); let f0 = reflectance(s);
	let diff = s.base * (1.0 - s.metal) / PI;
	// Glanz: Die Lampe hat eine Ausdehnung, also zählt der Punkt auf ihr, der dem Spiegelstrahl am nächsten ist.
	var to = b.to; var a = max(s.rough * s.rough, 0.002); var norm0 = 1.0;
	if (l.sun < 0.5) {
		let r = reflect(-s.v, s.n); var at = l.at - s.p; let along = dot(l.axis, l.axis);
		if (along > 0.0) {
			let rl = dot(r, l.axis); let t = (dot(r, at) * rl - dot(at, l.axis)) / max(along - rl * rl, 1e-4);
			at += l.axis * clamp(t, -1.0, 1.0);
		}
		let c = dot(at, r) * r - at; let q = at + c * sat(l.size / max(length(c), 1e-4));
		to = normalize(q);
		let a2 = sat(a + (l.size + sqrt(along) * 0.5) / (2.0 * max(b.dist, 0.2))); norm0 = (a * a) / (a2 * a2); if (along > 0.0) { norm0 = a / a2; }
	}
	let h = normalize(to + s.v); let nh = sat(dot(s.n, h)); let vh = sat(dot(s.v, h)); let nls = max(dot(s.n, to), 1e-3);
	let a2 = a * a; let d0 = nh * nh * (a2 - 1.0) + 1.0; let d = a2 / (PI * d0 * d0);
	let g = 0.5 / max(nls * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nls * nls * (1.0 - a2) + a2), 1e-5);
	// Am Rand spiegeln Haut und Wolle viel weniger als Lack, der Flaum schluckt den Glanz. So rau sind nur Stoffe
	let f = mix(fresnel(f0, vh), f0 * (1.0 + 2.0 * pow(1.0 - vh, 5.0)), max(s.flesh, smoothstep(0.87, 0.93, s.rough) * (1.0 - s.metal)));
	return b.color * (under(s, nl) * diff * (1.0 - f) + max(nl, 0.0) * min(d * g * norm0, 60.0) * f);
}
`,"./shaders/shadow.wgsl":`// Nur die Tiefe aus der Sicht einer Lampe.
#include "common"
#include "instance"
struct ShadowView { viewProj: mat4x4f, at: vec4f, info: vec4f }
@group(1) @binding(0) var<storage, read> instances: array<Instance>;
@group(1) @binding(1) var<storage, read> visible: array<u32>;
@group(1) @binding(2) var<uniform> S: ShadowView;

struct Out { @builtin(position) clip: vec4f, @location(0) world: vec3f, @location(1) @interpolate(flat) id: u32 }

@vertex fn vs(@location(0) pos: vec3f, @location(1) nor: vec4f, @builtin(instance_index) index: u32) -> Out {
	let id = visible[index];
	let it = instances[id];
	var w = place(it.m0, it.m1, it.m2, pos);
	if (((it.info.x >> 8u) & HAS_BEND) != 0u) { let o = instances[id + 1u]; w = mix(w, place(o.m0, o.m1, o.m2, pos), nor.w); }
	var o: Out;
	o.world = w; o.id = id;
	o.clip = S.viewProj * vec4f(w, 1.0);
	return o;
}
/// Nur für Körper, die es nicht in jeder Zeit gibt.
@fragment fn fs(v: Out) {
	let it = instances[v.id];
	let fray = textureSampleLevel(noise3d, sWrap, v.world * 0.23, 0.0);
	let era = eraAt(v.world, (it.info.z >> 4u) & 3u, fray.x * 0.6 + fray.z * 0.4);
	if (((it.info.x >> 8u) & HAS_ERA) != 0u) {
		let allowed = vec4f(vec4u(it.info.z, it.info.z >> 1u, it.info.z >> 2u, it.info.z >> 3u) & vec4u(1u));
		if (dot(era.w, allowed) < 0.35 + 0.3 * fray.z) { discard; }
	}
	if (it.more.w > 0.0 && fray.z * 0.7 + hash31(floor(v.world * 60.0)) * 0.3 < it.more.w) { discard; }
}
`,"./shaders/taa.wgsl":`// Sammelt über mehrere Bilder Bildpunkte ein und vergrößert dabei auf volle Auflösung.
#include "common"
@group(1) @binding(0) var nowTex: texture_2d<f32>;
@group(1) @binding(1) var depthTex: texture_depth_2d;
@group(1) @binding(2) var motionTex: texture_2d<f32>;
@group(1) @binding(3) var oldTex: texture_2d<f32>;
@group(1) @binding(4) var<storage, read> eye: array<f32>;
@group(1) @binding(5) var outTex: texture_storage_2d<rgba16float, write>;

fn soft(c: vec3f) -> vec3f { let k = eye[0]; return c * k / (1.0 + lum(c) * k); }
fn hard(c: vec3f) -> vec3f { let k = eye[0]; return c / (max(1.0 - lum(c), 0.004) * k); }
fn toY(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn fromY(c: vec3f) -> vec3f { let t = c.x - c.z; return vec3f(t + c.y, c.x + c.z, t - c.y); }

fn history(uv: vec2f) -> vec4f {
	let size = F.outSize.xy; let p = uv * size; let c = floor(p - 0.5) + 0.5; let f = p - c;
	let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
	let w12 = w1 + w2; let t0 = (c - 1.0) / size; let t3 = (c + 2.0) / size; let t12 = (c + w2 / w12) / size;
	var r = textureSampleLevel(oldTex, sClamp, vec2f(t12.x, t0.y), 0.0) * w12.x * w0.y;
	r += textureSampleLevel(oldTex, sClamp, vec2f(t0.x, t12.y), 0.0) * w0.x * w12.y;
	r += textureSampleLevel(oldTex, sClamp, t12, 0.0) * w12.x * w12.y;
	r += textureSampleLevel(oldTex, sClamp, vec2f(t3.x, t12.y), 0.0) * w3.x * w12.y;
	r += textureSampleLevel(oldTex, sClamp, vec2f(t12.x, t3.y), 0.0) * w12.x * w3.y;
	let total = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
	return max(r / total, vec4f(0.0));
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	if (any(vec2f(id.xy) >= F.outSize.xy)) { return; }
	let uv = (vec2f(id.xy) + 0.5) * F.outSize.zw; let rp = uv * F.size.xy; let j = F.jitter.xy;
	let base = vec2i(floor(rp + j)); let top = vec2i(F.size.xy) - 1; let up = F.outSize.x * F.size.z;
	var sum = vec3f(0.0); var total = 0.0; var m1 = vec3f(0.0); var m2 = vec3f(0.0); var lo = vec3f(1e9); var hi = vec3f(-1e9); var near = -1.0; var at = base; var best = 0.0; var mw = 0.0;
	for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
		let q = clamp(base + vec2i(x, y), vec2i(0), top); let c = toY(soft(textureLoad(nowTex, q, 0).rgb));
		let d = (vec2f(base + vec2i(x, y)) + 0.5 - j) - rp; let dd = dot(d, d);
		let w = exp(-dd * 2.3 * min(up * up, 2.6)); sum += c * w; total += w; best = max(best, w);
		let b = exp(-dd * 0.9); m1 += c * b; m2 += c * c * b; mw += b; lo = min(lo, c); hi = max(hi, c);
		let z = textureLoad(depthTex, q, 0); if (z > near) { near = z; at = q; }
	} }
	let now = clamp(sum / max(total, 1e-4), lo, hi); m1 /= mw; let dev = sqrt(max(m2 / mw - m1 * m1, vec3f(0.0)));
	var motion = textureLoad(motionTex, clamp(at, vec2i(0), top), 0).xy;
	// Steht hinter einer Scheibe nur Himmel, hat sie ihre Bewegung selbst eingetragen
	if (near <= 0.0 && dot(motion, motion) == 0.0) { let c = F.prevViewProjStable * vec4f(F.prevCamPos + rayDir(uv) * 1000.0, 1.0); motion = uv - toUv(c); }
	let prev = uv - motion;
	var out = now; var age = 1.0;
	if (all(prev > vec2f(0.0)) && all(prev < vec2f(1.0)) && (F.flags & 1u) == 0u) {
		let h = history(prev); var c = toY(soft(h.rgb));
		let speed = length(motion * F.outSize.xy);
		let box = max(dev * mix(1.35, 0.9, sat(speed / 12.0)), vec3f(0.0015)); let e = (c - m1) / box; let over = max(abs(e.x), max(abs(e.y), abs(e.z)));
		if (over > 1.0) { c = m1 + (c - m1) / over; }
		// Das scharfe Abtasten schwingt an Kanten über. In Bewegung sammelt sich das zu dunklen Strichen
		c = mix(c, clamp(c, lo, hi), sat(speed * 2.0));
		age = min(h.a + best, mix(20.0, 9.0, sat(speed / 16.0)));
		let drift = abs(now.x - c.x) / max(max(now.x, c.x), 0.06);
		let k = clamp(best / max(age, 1.0), 0.02, 1.0) * mix(1.25, 0.8, sat(drift));
		out = mix(c, now, sat(k));
	}
	textureStore(outTex, id.xy, vec4f(max(hard(max(fromY(out), vec3f(0.0))), vec3f(0.0)), age));
}
`,"./shaders/unpack.wgsl":`// Setzt die beiden Dateien eines Fotos zu zwei Texturen mit je vier Kanälen zusammen.
// Das zweite Bild hat zwei Spalten und drei Reihen: Neigung x, Neigung y, Rauheit, Maske, Vertiefung. Es darf kleiner sein als das erste.
@group(0) @binding(0) var face: texture_2d<f32>;
@group(0) @binding(1) var sheet: texture_2d<f32>;
@group(0) @binding(2) var colourOut: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var reliefOut: texture_storage_2d<rgba8unorm, write>;

fn linear(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
fn plane(p: vec2u, h: u32, column: u32, row: u32) -> f32 { return textureLoad(sheet, p + vec2u(column, row) * h, 0).r; }

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	let n = textureDimensions(face).x; let h = textureDimensions(sheet).x / 2u; let p = id.xy;
	// Farben liegen als Wurzel im Speicher. Das ist nah genug an sRGB und braucht keine eigenen Ansichten
	if (all(p < vec2u(n))) { textureStore(colourOut, p, vec4f(sqrt(linear(textureLoad(face, p, 0).rgb)), plane(p * h / n, h, 1u, 1u))); }
	if (all(p < vec2u(h))) { textureStore(reliefOut, p, vec4f(plane(p, h, 0u, 0u), plane(p, h, 1u, 0u), plane(p, h, 0u, 1u), plane(p, h, 0u, 2u))); }
}
`,"./shaders/views.wgsl":`// Viermal dasselbe Deck: im Bau, im Sturm, im Eis, am Grund. Hinter den vier Bullaugen des oberen Gangs wird es aus
// Abständen berechnet, deshalb verschiebt sich beim Vorbeigehen alles richtig gegeneinander. Die Maße stammen vom Deck,
// über das man später geht (levels/deck.ts). Ursprung ist die Mitte des Bullauges, das Deck liegt DROP tiefer.
const DROP = 2.6;
const MAST = vec3f(0.0, 0.0, -19.7);
const MOON = vec3f(0.349, 0.419, -0.838);
/// Hier schweißt in der Werft jemand.
const WELD = vec3f(0.52, 0.60, -19.32);
var<private> era: i32;
/// Halbe Breite eines Bildpunkts je Meter, damit dünne Seile in der Ferne nicht flimmern.
const THIN = 0.0006;

fn bx(p: vec3f, h: vec3f) -> f32 { let q = abs(p) - h; return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0); }
fn rodTo(p: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 { let v = p - a; let w = b - a; return length(v - w * sat(dot(v, w) / dot(w, w))) - r; }
fn postY(p: vec3f, r: f32, h: f32) -> f32 { let q = vec2f(length(p.xz) - r, abs(p.y - h * 0.5) - h * 0.5); return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0); }
fn join(a: vec2f, d: f32, m: f32) -> vec2f { return select(a, vec2f(d, m), d < a.x); }
fn cellAt(x: f32, w: f32) -> f32 { return (fract(x / w) - 0.5) * w; }
fn soft3(p: vec3f) -> vec4f { return textureSampleLevel(noise3d, sWrap, p, 0.0); }

/// Abstand und Stoff: 0 Deck, 1 Anstrich, 2 dunkler Stahl, 3 Luke, 5 Container, 6 Gerüst, 7 rohes Blech, 8 Eis, 9 Bewuchs.
fn ship(w: vec3f) -> vec2f {
	var p = w;
	if (era == 3) {
		// Das Wrack liegt auf der Seite und mit dem Heck tiefer
		p = vec3f(p.x * 0.9816 + p.y * 0.1908, p.y * 0.9816 - p.x * 0.1908, p.z); p = vec3f(p.x, p.y * 0.9976 - p.z * 0.0698 - 0.25, p.z * 0.9976 + p.y * 0.0698);
	}
	let s = vec3f(abs(p.x), p.yz); let away = length(p - vec3f(0.0, DROP, 0.0)); let hair = away * THIN;
	// Deck und Schanzkleid
	var deck = bx(p - vec3f(0.0, -0.3, -31.0), vec3f(7.05, 0.3, 31.0));
	let mouth = bx(p - vec3f(0.0, 0.0, -8.6), vec3f(2.45, 1.6, 2.15));
	if (era == 0) {
		// Hier fehlen noch Platten: Man sieht die Balken und das Licht aus dem Laderaum
		let gap = min(mouth, min(bx(p - vec3f(4.9, 0.0, -18.5), vec3f(1.75, 1.0, 5.6)), bx(p - vec3f(-4.3, 0.0, -31.5), vec3f(2.3, 1.0, 6.2)))); deck = max(deck, -gap);
		if (p.y < 0.8 && mouth > 0.3) { let z = cellAt(p.z, 1.1); deck = min(deck, max(min(bx(vec3f(p.x, p.y + 0.32, z), vec3f(7.0, 0.26, 0.03)), bx(vec3f(p.x, p.y + 0.06, z), vec3f(7.0, 0.02, 0.10))), abs(p.z + 31.0) - 31.0)); }
	}
	var r = vec2f(deck, 0.0);
	let bracket = max(bx(vec3f(s.x - 6.78, p.y - 0.5, cellAt(p.z, 2.1)), vec3f(0.24, 0.5, 0.025)), (6.98 - 0.45 * (1.0 - p.y) - s.x) * 0.9);
	r = join(r, min(min(bx(s - vec3f(7.05, 0.5, -31.0), vec3f(0.04, 0.6, 31.0)), bx(s - vec3f(7.02, 1.12, -31.0), vec3f(0.11, 0.045, 31.0))), bracket), select(1.0, 7.0, era == 0));
	// Luken: vorn und hinten
	if (era == 0) {
		r = join(r, max(bx(p - vec3f(0.0, 0.39, -8.6), vec3f(2.7, 0.39, 2.4)), -mouth), 7.0);
		r = join(r, rodTo(p, vec3f(1.9, -3.5, -7.4), vec3f(1.9, 1.7, -7.0), 0.028 + hair), 6.0);
	} else {
		let z = p.z - select(-42.4, -8.6, p.z > -25.0);
		r = join(r, bx(vec3f(p.x, p.y - 0.37, z), vec3f(2.7, 0.4, 2.4)), 1.0);
		r = join(r, max(bx(vec3f(p.x, p.y - 0.85, cellAt(z, 0.77)), vec3f(2.64, 0.065, 0.36)), abs(z) - 2.31), 3.0);
	}
	// Mast mit Saling, Bäumen und Stagen
	let m = p - MAST;
	if (era == 0) {
		// Er hängt noch am Kran und wird gerade aufgesetzt
		let sway = sin(F.time * 0.45) * 0.05; let hang = 1.9 + 0.35 * sin(F.time * 0.12); var q = m - vec3f(0.0, hang, 0.0); q.x -= (13.0 - q.y) * sway * 0.5;
		r = join(r, max(length(q.xz) - mix(0.27, 0.15, sat(q.y / 12.0)), abs(q.y - 6.5) - 6.5), 7.0);
		r = join(r, bx(q - vec3f(0.0, 9.1, 0.0), vec3f(1.9, 0.14, 0.12)), 7.0);
		r = join(r, min(rodTo(vec3f(abs(q.x), q.yz), vec3f(0.3, 9.4, 0.0), vec3f(0.0, 15.5, 0.0), 0.02 + hair), rodTo(q, vec3f(0.0, 15.5, 0.0), vec3f(0.0, 30.0, 0.0), 0.03 + hair)), 2.0);
		r = join(r, postY(m, 0.42, 0.5), 7.0);
		// Am Mastfuß kniet einer und schweißt, an der Bordwand hängen Lampen
		let w1 = min(rodTo(p, vec3f(1.18, 0.22, -19.15), vec3f(0.99, 0.72, -19.28), 0.18), length(p - vec3f(0.86, 1.0, -19.30)) - 0.15); r = join(r, min(w1, min(rodTo(p, vec3f(0.95, 0.74, -19.12), vec3f(0.62, 0.64, -19.28), 0.055), rodTo(p, vec3f(1.16, 0.16, -19.05), vec3f(0.76, 0.08, -19.0), 0.085))), 2.0);
		let b = vec3f(s.x - 6.75, p.y, cellAt(p.z + 1.0, 6.0)); r = join(r, postY(b, 0.022 + hair, 2.3), 6.0); r = join(r, max(length(b - vec3f(0.0, 2.38, 0.0)) - 0.075, abs(p.z + 31.0) - 30.0), 4.0);
	} else if (era < 3) {
		r = join(r, postY(m, mix(0.27, 0.13, sat(p.y / 12.0)), 13.6), 1.0);
		r = join(r, bx(m - vec3f(0.0, 9.14, 0.0), vec3f(1.9, 0.14, 0.12)), 1.0);
		r = join(r, min(rodTo(m, vec3f(-0.35, 1.9, 0.2), vec3f(-1.6, 7.6, 9.2), 0.085 + hair), rodTo(m, vec3f(0.35, 1.9, -0.2), vec3f(1.6, 7.6, -9.2), 0.085 + hair)), 1.0);
		let st = vec3f(s.x, p.y, m.z); let foot = vec3f(6.95, 1.1, 0.0); let top = vec3f(0.15, 9.3, 0.0); let thin = 0.012 + hair;
		r = join(r, min(rodTo(st, top, foot + vec3f(0.0, 0.0, -1.2), thin), rodTo(vec3f(st.xy, abs(st.z)), top, foot + vec3f(0.0, 0.0, 5.5), thin)), 2.0);
		// Ladehaken am vorderen Baum, im Sturm schlägt er hin und her
		let b = m - vec3f(-1.6, 7.5, 9.2); let way = select(0.012, 0.13, era == 1); let dx = (sin(F.time * 1.15) + 0.35 * sin(F.time * 1.9 + 1.0)) * way * -b.y;
		r = join(r, min(rodTo(b - vec3f(dx, 0.0, 0.0), vec3f(0.0), vec3f(0.0, -3.6, 0.0), 0.012 + hair), bx(b - vec3f(dx, -3.85, 0.0), vec3f(0.13, 0.27, 0.11)) - 0.03), 2.0);
		r = join(r, rodTo(m, vec3f(-1.8, 9.1, 0.0), vec3f(-1.6, 7.6, 9.2), thin), 2.0);
		r = join(r, min(bx(vec3f(s.x - 1.9, p.y - 0.45, m.z - 0.2), vec3f(0.5, 0.45, 0.85)), max(length(vec2f(s.x - 1.9, p.y - 0.85)) - 0.34, abs(m.z - 0.2) - 1.1)), 3.0);
	} else {
		// Abgebrochen: Der obere Teil liegt über der Bordwand
		r = join(r, postY(m, 0.27, 5.2), 9.0); r = join(r, rodTo(m, vec3f(0.3, 5.3, 0.0), vec3f(7.9, 1.2, 4.6), 0.2), 9.0);
		r = join(r, rodTo(m, vec3f(-0.35, 1.9, 0.2), vec3f(-2.3, 6.2, 8.4), 0.1), 9.0);
		r = join(r, min(rodTo(m, vec3f(0.3, 5.2, 0.0), vec3f(-6.9, 1.1, 5.5), 0.02 + hair), rodTo(m, vec3f(-2.3, 6.2, 8.4), vec3f(-2.5, 1.0, 8.9), 0.02 + hair)), 9.0);
	}
	// Ladung: dieselben Container, hinter denen man später Deckung sucht
	if (era == 1 || era == 2) {
		let lz = select(select(-46.2, -27.6, p.z > -36.9), -15.4, p.z > -21.5); let rz = select(-37.4, -23.8, p.z > -30.6);
		let q = select(vec3f(p.x - 3.7, p.y - 1.28, p.z - rz), vec3f(p.x + 3.55, p.y - 1.28, p.z - lz), p.x < 0.1);
		r = join(r, bx(q, vec3f(3.0, 1.25, 1.19)) - 0.03, 5.0); if (era == 2) { r = join(r, bx(q - vec3f(0.0, 1.36, 0.0), vec3f(2.96, 0.07, 1.15)) - 0.07 * soft3(p * 0.11).x - 0.03, 10.0); }
	} else if (era == 3) {
		// Einer ist noch da, er ist gegen die Bordwand gerutscht
		var q = p - vec3f(4.3, 1.75, -25.5); q = vec3f(q.x * 0.94 + q.y * 0.34, q.y * 0.94 - q.x * 0.34, q.z); r = join(r, bx(q, vec3f(3.0, 1.25, 1.19)) - 0.06, 9.0);
	}
	// Lüfter und der Mast mit den Scheinwerfern
	if (era > 0) {
		let v = vec3f(s.x - 4.75, p.y, p.z + 9.9); let head = length(v - vec3f(0.0, 1.5, 0.14));
		r = join(r, min(postY(v, 0.19, 1.4), max(abs(head - 0.32) - 0.03, v.z - 0.34)), select(1.0, 9.0, era == 3));
		let f = p - vec3f(6.1, 0.0, -10.4);
		if (era < 3) { r = join(r, min(postY(f, 0.085, 6.4), min(rodTo(f, vec3f(-0.9, 5.8, 0.0), vec3f(0.5, 6.4, 0.0), 0.05), min(length(f - vec3f(-0.9, 5.7, 0.1)) - 0.24, length(f - vec3f(0.45, 6.2, 0.1)) - 0.24))), 2.0); }
	}
	// Brückenhaus am Ende des Decks
	let far = bx(p - vec3f(0.0, 7.4, -61.0), vec3f(7.6, 7.6, 7.4));
	if (far > 1.0) { r = join(r, far + 0.3, 1.0); } else {
		let skin = select(select(1.0, 9.0, era == 3), 7.0, era == 0);
		var low = min(bx(p - vec3f(0.0, 1.45, -60.2), vec3f(7.0, 1.45, 6.0)), bx(p - vec3f(0.0, 4.4, -61.0), vec3f(5.4, 1.5, 5.4)));
		var top = bx(p - vec3f(0.0, 7.3, -58.0), vec3f(6.5, 1.4, 2.5));
		if (era == 0) {
			// Erst das Gerippe: Spanten und Decks, dazwischen sieht man hindurch
			let hx = max(abs(cellAt(p.x, 1.3)) - 0.56, abs(cellAt(p.y + 0.05, 1.45)) - 0.62); let hz = max(abs(cellAt(p.z, 1.3)) - 0.56, abs(cellAt(p.y + 0.05, 1.45)) - 0.62);
			top = max(top, -min(hx, hz)); low = max(low, select(-min(hx, hz), -9.0, p.y < 2.9 && p.x < 1.0));
		}
		r = join(r, min(low, top), skin);
		r = join(r, bx(p - vec3f(0.0, 2.96, -60.2), vec3f(7.3, 0.06, 6.3)), skin);
		if (era != 0) {
			r = join(r, bx(p - vec3f(0.0, 8.78, -57.9), vec3f(6.95, 0.08, 3.1)), skin);
			r = join(r, min(rodTo(p, vec3f(0.0, 8.8, -58.7), vec3f(0.0, 14.3, -59.1), 0.14), bx(p - vec3f(0.0, 12.25, -59.0), vec3f(2.4, 0.06, 0.06))), skin);
			let a = select(F.time * 0.9, 0.7, era == 3); let q = p - vec3f(0.0, 13.55, -58.8); r = join(r, bx(vec3f(q.x * cos(a) + q.z * sin(a), q.y, q.z * cos(a) - q.x * sin(a)), vec3f(1.3, 0.13, 0.13)), 2.0);
			r = join(r, postY(p - vec3f(0.0, 8.7, -62.6), 1.12, 5.0), 2.0);
		}
	}
	if (era == 0) {
		// Gerüst: dicht vor der Scheibe und vor dem Brückenhaus
		let g0 = min(rodTo(p, vec3f(-0.44, 0.0, -0.62), vec3f(-0.44, 9.0, -0.62), 0.024), rodTo(p, vec3f(-4.0, 2.93, -0.67), vec3f(4.0, 2.93, -0.67), 0.024));
		r = join(r, min(g0, min(length(p - vec3f(-0.44, 2.93, -0.645)) - 0.045, bx(p - vec3f(0.0, 3.24, -0.85), vec3f(3.0, 0.02, 0.24)))), 6.0);
		let box = bx(p - vec3f(0.0, 5.2, -53.4), vec3f(7.4, 5.2, 0.7));
		if (box < 1.0) {
			let q = vec3f(cellAt(p.x, 1.8), p.y, abs(p.z + 53.4) - 0.55); let lev = cellAt(p.y, 1.95);
			let pole = min(length(q.xz) - 0.05, min(length(vec2f(lev, q.z)) - 0.05, bx(vec3f(0.0, lev + 0.08, p.z + 53.4), vec3f(1.0, 0.03, 0.5))));
			r = join(r, max(pole, box), 6.0);
		} else { r = join(r, box - 0.2, 6.0); }
		// Dock: Kaimauern, Kranbeine, Brücke des Krans und seine Last
		r = join(r, bx(vec3f(s.x - 27.0, p.y + 13.0, p.z + 50.0), vec3f(10.0, 11.0, 90.0)), 7.0);
		let leg = vec3f(s.x - 18.4, p.y - 8.0, p.z + 33.0); r = join(r, min(bx(vec3f(leg.x, leg.y, abs(leg.z) - 3.2 + leg.y * 0.10), vec3f(0.42, 11.0, 0.42)), bx(vec3f(p.x, p.y - 20.0, abs(p.z + 33.0) - 1.9), vec3f(21.0, 0.9, 0.35))), 6.0);
		let c = vec3f(p.x - 3.2 - 5.0 * sin(F.time * 0.06), p.yz); r = join(r, bx(c - vec3f(0.0, 18.4, -33.0), vec3f(1.5, 0.7, 2.2)), 2.0);
		let pl = c - vec3f(0.0, 10.4 + 0.6 * sin(F.time * 0.09), -33.0); let t1 = F.time * 0.05; r = join(r, bx(vec3f(pl.x * cos(t1) + pl.z * sin(t1), pl.y, pl.z * cos(t1) - pl.x * sin(t1)), vec3f(2.6, 0.06, 1.7)), 7.0);
		r = join(r, rodTo(vec3f(abs(pl.x), pl.y, abs(pl.z)), vec3f(1.6, 0.0, 1.0), vec3f(0.0, 3.2, 0.0), 0.02 + hair), 2.0); r = join(r, rodTo(c, vec3f(0.0, 13.6, -33.0), vec3f(0.0, 18.0, -33.0), 0.04 + hair), 2.0);
	} else if (era == 2) {
		// Zapfen an der Kante über dem Glas und an der Bordwand
		if (p.z > -1.2) {
			let id = floor(p.x / 0.085); let h = hash21(vec2f(id, 3.0)); let len = 0.07 + 0.50 * h * h * h; let q = vec3f(cellAt(p.x, 0.085) + (h - 0.5) * 0.03, 3.05 - p.y, p.z + 0.30 - 0.06 * h);
			let rr = (0.006 + 0.016 * h) * pow(1.0 - sat(q.y / len), 0.7) * (1.0 + 0.10 * sin(q.y * 55.0 + h * 20.0)); r = join(r, max(length(q.xz) - rr, max(q.y - len, -q.y - 0.06)) * 0.6, 8.0); r = join(r, (bx(p - vec3f(0.0, 3.19, -0.28), vec3f(9.0, 0.10, 0.10)) - 0.035 - 0.05 * soft3(p * vec3f(0.55, 0.3, 0.5)).x) * 0.8, 10.0);
		}
		let id = floor(p.z / 0.36); let h = hash21(vec2f(id, sign(p.x) + 5.0)); let len = 0.16 + 0.5 * h; let q = vec3f(s.x - 6.9, 1.1 - p.y, cellAt(p.z, 0.36)); r = join(r, max(length(q.xz) - 0.06 * (1.0 - sat(q.y / len)), max(q.y - len, -0.02 - q.y)) * 0.7, 8.0);
		// Der Wind hat den Schnee an die Bordwand und an die Luke getragen
		let n = soft3(vec3f(p.xz * 0.06, 0.3)).x; let bank = 0.05 + 0.9 * sat((s.x - 5.0) / 2.0) * n + 0.55 * n * exp(-max(s.x - 2.7, 0.0) * 1.1) * sat(1.0 - abs(p.z + 8.6) / 6.0); r = join(r, max((p.y - bank) * 0.6, s.x - 7.0), 10.0);
	} else if (era == 3) {
		// Tang: wächst auf dem Deck und hängt vor der Scheibe
		let g = vec2f(1.5, 1.7); let id = floor(p.xz / g); let h = hash21(id + 0.5); let hh = hash21(id + 9.5); let high = select(0.0, 0.7 + 3.4 * hh * hh, h > 0.5) * smoothstep(-3.0, -6.0, p.z);
		let sw = sin(F.time * 0.5 + p.y * 1.1 + h * 20.0) * 0.085 * p.y; let c = (fract(p.xz / g) - 0.5) * g - vec2f(sw + (hh - 0.5) * 0.7, sw * 0.6 + (h - 0.7) * 0.8);
		let wide = 0.125 * sqrt(sat(p.y * 1.6 + 0.25)) * sat((high - p.y) * 1.1) * (1.0 + 0.20 * sin(p.y * 13.0 + h * 9.0));
		let turn = vec2f(c.x + 0.5 * c.y * sin(p.y * 2.1 + h * 6.0), c.y + 0.05 * sin(p.y * 11.0 + c.x * 30.0)); r = join(r, max(length(turn * vec2f(1.0, 2.4)) - wide, max(p.y - high, s.x - 7.0)) * 0.42, 9.0);
		if (w.z > -1.1) {
			let i2 = floor(w.x / 0.2); let h2 = hash21(vec2f(i2, 8.0)); let y = 3.3 - w.y; let q = vec2f(cellAt(w.x, 0.2) + sin(F.time * 0.7 + y * 5.0 + h2 * 9.0) * 0.055 * y, w.z + 0.36 + 0.10 * h2);
			r = join(r, max(length(q * vec2f(1.0, 2.6)) - 0.021 * (1.0 + 0.5 * sin(y * 30.0 + h2 * 5.0)), y - 0.12 - 0.75 * h2 * h2) * 0.5, 9.0);
		}
		r.x -= 0.05 * soft3(p * 0.16).y * sat(away * 0.3);
	}
	return r;
}
fn shipNormal(p: vec3f, e: f32) -> vec3f {
	let k = vec2f(1.0, -1.0);
	return normalize(k.xyy * ship(p + k.xyy * e).x + k.yyx * ship(p + k.yyx * e).x + k.yxy * ship(p + k.yxy * e).x + k.xxx * ship(p + k.xxx * e).x);
}
/// Wie viel Licht aus Richtung l ankommt, mit weichem Rand.
fn clearTo(p: vec3f, l: vec3f, far: f32, hard: f32) -> f32 {
	var t = 0.12; var k = 1.0;
	for (var i = 0; i < 18; i++) { let d = ship(p + l * t).x; k = min(k, hard * d / t); t += clamp(d, 0.10, 2.4); if (k < 0.01 || t > far) { break; } }
	return sat(k);
}
/// Streulicht einer Lampe im Dunst entlang des Blicks, geschlossen gelöst.
fn veil(o: vec3f, d: vec3f, at: vec3f, far: f32) -> f32 {
	let q = o - at; let b = dot(d, q); let s = 1.0 / sqrt(max(dot(q, q) - b * b, 0.004)); return s * (atan((far + b) * s) - atan(b * s));
}

// --- Was hinter der Bordwand liegt ---

/// See im Sturm: Höhe, und wie nah der Kamm am Brechen ist.
fn swell(p: vec2f) -> vec2f {
	let t = F.time; let a = soft3(vec3f(p * vec2f(0.0048, 0.0070) + vec2f(0.004, 0.0165) * t, 0.2 + t * 0.002)); let b = soft3(vec3f(p * vec2f(0.019, 0.026) + vec2f(-0.010, 0.040) * t, 0.6));
	let r1 = 1.0 - abs(a.x * 2.0 - 1.0) * 2.1; let r2 = 1.0 - abs(b.x * 2.0 - 1.0) * 1.8; return vec2f(-4.4 + 5.6 * r1 * abs(r1) + 1.3 * r2 - 9.0 * smoothstep(13.0, 8.0, abs(p.x)) * step(-76.0, p.y), r1 * 0.72 + r2 * 0.28);
}
/// Packeis: Schollen mit Rissen dazwischen, aufgeworfene Rücken.
fn pack(p: vec2f) -> vec2f {
	let a = soft3(vec3f(p * 0.010, 0.35)); let b = soft3(vec3f(p * 0.043 + a.xz * 0.05, 0.8)); let crest = pow(sat(1.0 - abs(a.x * 2.0 - 1.0) * 3.2), 2.0); let crack = smoothstep(0.10, 0.03, abs(a.z - 0.5)) * (1.0 - crest);
	return vec2f(-3.3 + crest * (0.6 + 3.4 * b.y * b.y) + 0.32 * b.x - 0.35 * crack, crack);
}
fn ground(p: vec2f) -> vec2f {
	if (era == 1) { return swell(p); }
	if (era == 2) { return pack(p); }
	let a = soft3(vec3f(p * 0.016, 0.1)); let b = soft3(vec3f(p * 0.07, 0.6)); return vec2f(-4.3 - 0.16 * p.x + a.x * 3.4 + b.y * 0.8, b.y);
}
/// Trifft der Blick auf See, Eis oder Grund? Liefert die Strecke, sonst -1.
fn groundHit(o: vec3f, d: vec3f, top: f32, far: f32) -> f32 {
	if (d.y > -0.0005 && o.y > top) { return -1.0; }
	var t = max((top - o.y) / min(d.y, -0.0005), 4.0); if (t > far) { return -1.0; }
	var was = t; var gap = 1.0;
	for (var i = 0; i < 40; i++) {
		let p = o + d * t; let h = p.y - ground(p.xz).x;
		if (h < 0.0) { return mix(was, t, gap / max(gap - h, 1e-4)); }
		gap = h; was = t; t += max(h * 0.62, 0.25 + t * 0.016); if (t > far) { break; }
	}
	return -1.0;
}
fn groundNormal(p: vec2f, e: f32) -> vec3f { let h = ground(p).x; return normalize(vec3f(h - ground(p + vec2f(e, 0.0)).x, e, h - ground(p + vec2f(0.0, e)).x)); }

/// Polarlicht als Vorhang: unten scharf, nach oben auslaufend, mit senkrechten Strahlen.
fn curtain(d: vec3f) -> vec3f {
	let a = atan2(d.x, -d.z); let e = asin(clamp(d.y, -1.0, 1.0)); var c = vec3f(0.0); let t = F.time;
	for (var i = 0; i < 3; i++) {
		let fi = f32(i); let n = soft3(vec3f(a * 0.22 + fi * 0.37 + t * 0.0011, fi * 0.31, t * 0.0016)); let n2 = soft3(vec3f(a * 0.62 + n.x * 0.3, fi * 0.2 + 0.5, t * 0.003));
		let foot = 0.05 + fi * 0.16 + (n.x - 0.5) * 0.62 + (n2.x - 0.5) * 0.16; let up = (e - foot) / (0.17 + 0.17 * n.z + fi * 0.06);
		let ray = soft3(vec3f(a * 3.1 + n.x * 2.0 + t * 0.004 * (fi - 1.0), t * 0.006, fi * 0.27)).z; let rays = 0.30 + 1.25 * smoothstep(0.34, 0.74, ray * (0.72 + 0.56 * n2.z));
		let body = smoothstep(-0.035, 0.03, up) * exp(-max(up, 0.0) * 2.3) * rays * smoothstep(0.30, 0.56, n2.y * 0.5 + n.z * 0.5);
		c += body * mix(mix(vec3f(0.42, 1.0, 0.55), vec3f(0.08, 0.95, 0.42), sat(up * 5.0)), vec3f(0.45, 0.14, 0.85), smoothstep(0.35, 1.7, up)) * (1.0 - fi * 0.22);
	}
	return c * 0.85;
}
/// Blitz im Sturm: alle paar Sekunden ein Zucken.
fn bolt(t: f32) -> f32 {
	let k = floor(t / 7.3); let a = t - k * 7.3 - 1.0 - 4.5 * hash21(vec2f(k, 2.0)); if (a < 0.0 || a > 0.8 || hash21(vec2f(k, 5.0)) < 0.3) { return 0.0; }
	return exp(-a * 7.0) * (0.55 + 0.45 * sin(a * 70.0)) + 0.6 * exp(-abs(a - 0.24) * 22.0);
}
fn stormSky(d: vec3f) -> vec3f {
	let q = d.xz / (abs(d.y) + 0.17); let t = F.time; let a = soft3(vec3f(q * 0.055 + vec2f(0.004, 0.011) * t, t * 0.003)); let b = soft3(vec3f(q * 0.15 + vec2f(0.008, 0.027) * t + a.xz * 0.16, 0.4));
	let n = a.x * 0.6 + b.x * 0.4; let thick = smoothstep(0.34, 0.68, n); let rag = smoothstep(0.45, 0.75, b.z * 0.5 + n * 0.5);
	var c = mix(vec3f(0.27, 0.32, 0.36), vec3f(0.013, 0.019, 0.029), thick) * (0.55 + 0.65 * rag); c = mix(c, vec3f(0.115, 0.14, 0.15), exp(-max(d.y, 0.0) * 10.0) * 0.7);
	return c + vec3f(0.55, 0.68, 1.0) * bolt(t) * (0.25 + 1.5 * (1.0 - thick)) * (0.4 + 0.6 * pow(sat(dot(d, normalize(vec3f(-0.45, 0.28, -0.85)))), 3.0));
}

// --- Auf dem Glas ---

/// Tropfen, die in Rucken das Glas hinablaufen. Ergibt die Höhe des Wassers.
fn bead(q0: vec2f, s: f32) -> f32 {
	let g = vec2f(0.052, 0.19) / s; var q = q0; let col = floor(q.x / g.x); let hc = hash21(vec2f(col, s * 7.0)); q.y += F.time * (0.016 + 0.03 * hc) + hc * 3.0;
	let id = vec2f(col, floor(q.y / g.y)); let h = hash21(id + s); let h2 = hash21(id * 1.7 + 4.0); let f = fract(q / g) - 0.5; if (h < 0.66) { return 0.0; }
	let run = fract(F.time * (0.10 + 0.14 * h2) + h); let y = -0.36 + 0.72 * (smoothstep(0.0, 0.9, run) - smoothstep(0.9, 1.0, run)); let x = (h2 - 0.5) * 0.5 + 0.05 * sin(q0.y * 60.0 + h * 9.0);
	let v = (f - vec2f(x, -y)) * g * s / 0.0105; let k = sat(1.0 - dot(v, v) * (0.8 + 1.5 * h2)); let drop = k * k * 1.1; let trail = smoothstep(0.0055, 0.001, abs(f.x - x) * g.x * s) * step(-y, f.y) * smoothstep(0.5, 0.1, f.y) * 0.018;
	return max(drop, trail);
}
fn film(q: vec2f) -> f32 {
	// Alle paar Sekunden schlägt Gischt gegen die Scheibe und läuft ab
	let k = fract(F.time / 11.0) * 11.0; let wash = exp(-k * 1.3) * smoothstep(0.0, 0.12, k); let a = F.time * 2.2; let sheet = 0.5 + 0.28 * sin(q.x * 21.0 + 2.6 * sin(q.y * 8.0 + a)) + 0.22 * sin(q.x * 43.0 - 2.1 * sin(q.y * 12.0 + a * 1.4));
	return max(bead(q, 1.25), bead(q + 0.41, 2.3) * 0.5) * (1.0 - wash) + wash * sheet * 0.7;
}
/// Flocken, Tropfen oder Schwebteilchen in fünf Ebenen hintereinander, mit richtiger Verschiebung.
fn motes(o: vec3f, d: vec3f, far: f32, r: f32, drift: vec2f, rare: f32, long: f32) -> f32 {
	var sum = 0.0; var z = -0.7;
	for (var i = 0; i < 5; i++) {
		let t = (z - o.z) / d.z; let g = 0.16 * f32(i + 2); z *= 2.05; if (t < 0.0 || t > far) { continue; }
		let q = ((o + d * t).xy - drift * F.time) / vec2f(g, g * long); let id = floor(q); let h = hash21(id + f32(i) * 17.0); if (h < rare) { continue; }
		let c = (fract(q) - 0.5 - (vec2f(hash21(id + 3.1), h) - 0.5) * 0.6) * vec2f(g, g); let w = max(r * (0.5 + hash21(id + 7.7)), t * 0.0009); sum += smoothstep(w, w * 0.2, length(c)) * min(1.0, r / (t * 0.0009)) / (1.0 + t * 0.12);
	}
	return sum;
}

// --- Zusammen ---

/// Die Fenster der Brücke. In der Mitte steht jemand und sieht herüber.
fn lamplit(p: vec3f) -> f32 {
	if (era == 0 || era == 3) { return 0.0; }
	if (p.z > -54.0) { return 0.0; }
	if (p.z < -55.3 && p.z > -55.7 && p.y > 6.72 && p.y < 8.05) {
		let who = vec2f(p.x + 1.36 + 0.05 * sin(F.time * 0.21), p.y); let body = min(length((who - vec2f(0.0, 7.54)) * vec2f(1.0, 0.86)) - 0.125, max(length((who - vec2f(0.0, 6.86)) * vec2f(1.0, 0.62)) - 0.30, who.y - 7.5));
		return smoothstep(0.50, 0.44, abs(cellAt(p.x + 0.72, 1.445)) * 0.75) * (0.62 + 0.38 * sat(1.0 - abs(p.x + 1.0) * 0.16)) * smoothstep(-0.015, 0.03, body) * smoothstep(6.72, 6.8, p.y) * smoothstep(8.05, 7.97, p.y);
	}
	let q = vec2f(abs(p.x) - 4.4, p.y - 1.75); if (p.z > -54.35 && p.y < 2.9) { return smoothstep(0.22, 0.17, length(q)) * 0.8; }
	return 0.0;
}
fn arcLight(t: f32) -> f32 { return step(0.38, fract(t * 0.19)) * (0.45 + 0.55 * step(0.45, hash21(vec2f(floor(t * 27.0), 1.0)))); }

/// So weit weg liegt, was shipView zuletzt getroffen oder um weniger als zwei Bildpunkte verfehlt hat. So bewegen sich beide Seiten einer Kante gleich.
var<private> viewFar: f32 = 300.0;
fn shipView(kind: i32, eye: vec3f, look: vec3f, glass: vec2f, px: vec2f) -> vec3f {
	era = kind; var d = look; let o = eye + vec3f(0.0, DROP, 0.0); let t = F.time; var wet = 0.0;
	if (era == 1) {
		let e = 0.0016; let h = film(glass); let n = vec2f(h - film(glass + vec2f(e, 0.0)), h - film(glass + vec2f(0.0, e))) / e; wet = h; d = normalize(d + vec3f(clamp(n * 0.0055, vec2f(-0.9), vec2f(0.9)), 0.0));
	}
	d.z = min(d.z, -0.02);
	var s = (-0.1 - o.z) / d.z + 0.02 * ign(px, F.frame); var m = -1.0; var p = o; var grazed = 1e4; let pixel = 4.0 * F.tanY * F.size.w;
	for (var i = 0; i < 88; i++) { p = o + d * s; let r = ship(p); if (r.x < pixel * s) { grazed = min(grazed, s); } if (r.x < 0.0007 * s) { m = r.y; break; } s += r.x * 0.92; if (s > 84.0) { break; } }
	// Umgebung
	var tb = 400.0; var c: vec3f; var air: vec3f; var thick: f32;
	if (era == 0) {
		air = vec3f(0.034, 0.024, 0.020); thick = 0.0095; c = vec3f(0.005, 0.009, 0.020) + vec3f(0.070, 0.041, 0.022) * exp(-max(d.y, 0.0) * 5.0);
		for (var i = 2; i < 5; i++) {
			// Weitere Kräne im Dunst
			let fi = f32(i); let depth = 30.0 + fi * 24.0; let q = d / max(length(d.xz), 0.1) * depth; let a = atan2(d.x, -d.z) * depth; let cell = floor(a / 24.0 + fi * 0.37); let x = (a / 24.0 + fi * 0.37 - cell - 0.5) * 24.0; let hgt = 15.0 + 12.0 * hash21(vec2f(cell, fi)); let y = q.y + 3.0;
			let mast = smoothstep(0.9, 0.7, abs(x)) * step(y, hgt); let arm = smoothstep(0.55, 0.35, abs(y - hgt - (x - 2.0) * 0.30)) * step(abs(x - 4.0), 7.5); let rope = smoothstep(0.10, 0.03, abs(x - 10.0)) * step(y, hgt + 2.4) * step(hgt - 5.0, y);
			c = mix(c, vec3f(0.014, 0.010, 0.009) + air * (0.35 + fi * 0.13), max(max(mast, arm), rope * 0.7)); let l = length(vec2f(x + 1.4, y - hgt - 1.2)); c += vec3f(1.0, 0.60, 0.26) * (exp(-l * 2.2) * 1.6 + exp(-l * 0.30) * 0.07);
		}
	} else if (era == 1) {
		// Das Schiff rollt und stampft: See und Himmel kippen, das Deck bleibt stehen
		let a1 = 0.085 * sin(t * 0.52) + 0.03 * sin(t * 0.83 + 1.0); let a2 = 0.055 * sin(t * 0.43 + 0.7) + 0.02;
		let tip = mat3x3f(vec3f(cos(a1), sin(a1), 0.0), vec3f(-sin(a1), cos(a1), 0.0), vec3f(0.0, 0.0, 1.0)) * mat3x3f(vec3f(1.0, 0.0, 0.0), vec3f(0.0, cos(a2), sin(a2)), vec3f(0.0, -sin(a2), cos(a2)));
		let env = tip * d; let oe = tip * o + vec3f(0.0, 1.1 * sin(t * 0.43 - 0.5), 0.0); air = vec3f(0.086, 0.104, 0.113); thick = 0.0092; c = stormSky(env);
		let h = groundHit(oe, env, 3.2, 330.0);
		if (h > 0.0) {
			tb = h; let q = oe + env * h; let w = swell(q.xz); let small = soft3(vec3f(q.xz * 0.11 + vec2f(0.03, 0.10) * t, t * 0.05)); let n = normalize(groundNormal(q.xz, 0.35 + h * 0.006) + vec3f(small.x - 0.5, 0.0, small.z - 0.5) * 0.55);
			let f = 0.02 + 0.98 * pow(1.0 - sat(dot(n, -env)), 5.0); let r = reflect(env, n); let sky = mix(vec3f(0.17, 0.205, 0.225), vec3f(0.050, 0.064, 0.080), sat(r.y * 1.8));
			let thin = sat((w.y - 0.45) * 1.7) * sat(0.5 + 0.9 * n.z); c = mix(vec3f(0.008, 0.020, 0.025) + vec3f(0.020, 0.075, 0.070) * thin, sky, f);
			let lace = soft3(vec3f(q.xz * 0.055 + small.xz * 0.05 + vec2f(0.004, 0.018) * t, 0.3)).w; let foam = smoothstep(0.66, 0.95, w.y + 0.30 * (lace - 0.5) + 0.1 * small.z) + 0.42 * smoothstep(0.60, 0.80, lace) * smoothstep(0.1, 0.8, w.y);
			c = mix(c, vec3f(0.40, 0.44, 0.45) * (0.45 + 0.55 * sat(n.y)), sat(foam)); c += vec3f(0.5, 0.65, 1.0) * bolt(t) * 0.22 * (f + foam);
		}
	} else if (era == 2) {
		air = vec3f(0.014, 0.031, 0.045); thick = 0.0042; c = vec3f(0.0055, 0.0095, 0.021) + vec3f(0.018, 0.034, 0.050) * exp(-max(d.y, 0.0) * 8.0) + curtain(d) + vec3f(0.9, 0.95, 1.0) * stars(d) * 0.55;
		let mo = dot(d, MOON); c += vec3f(0.80, 0.88, 1.0) * (pow(sat(mo), 700.0) * 0.16 + pow(sat(mo), 40.0) * 0.045); c = mix(c, skyOf(2.0, d, 1.0), smoothstep(0.99940, 0.99955, mo));
		// Eisberge am Horizont, vom Mond gestreift
		let a = atan2(d.x, -d.z); let n = soft3(vec3f(a * 0.55, 0.15, 0.9)); let n2 = soft3(vec3f(a * 2.1, d.y * 3.0, 0.4)); let hi = 0.008 + 0.16 * smoothstep(0.50, 0.66, n.x) * (0.72 + 0.5 * n2.x);
		c = mix(c, vec3f(0.030, 0.052, 0.078) * (0.55 + 1.5 * smoothstep(0.42, 0.66, n2.z + (n.z - 0.5) * 0.6)) + vec3f(0.01, 0.045, 0.03), smoothstep(0.004, -0.004, d.y - hi));
		let h = groundHit(o, d, 1.1, 300.0);
		if (h > 0.0) {
			tb = h; let q = o + d * h; let w = pack(q.xz); let n3 = groundNormal(q.xz, 0.25 + h * 0.004); let g = soft3(vec3f(q.xz * 0.09, 0.2)); let sun = sat(dot(n3, MOON)) + 0.10;
			c = mix(vec3f(0.62, 0.70, 0.78) * (0.72 + 0.5 * g.z), vec3f(0.05, 0.10, 0.14), w.y) * (vec3f(0.40, 0.54, 0.80) * 0.36 * sun + vec3f(0.020, 0.075, 0.058) * (0.5 + 0.5 * n3.y)); c += vec3f(0.5, 0.65, 0.9) * pow(sat(dot(reflect(d, n3), MOON)), 24.0) * 0.28 * (0.2 + w.y);
		}
	} else {
		let light = pow(sat(d.y * 0.62 + 0.52), 3.0); let fan = atan2(d.x + 0.25, d.y + 1.5) * 1.3; let beam = soft3(vec3f(fan * 1.7 + t * 0.0016, t * 0.0035, 0.2)).x * soft3(vec3f(fan * 4.1 - t * 0.0021, 0.6, t * 0.003)).x;
		air = vec3f(0.0035, 0.024, 0.030) + vec3f(0.010, 0.100, 0.108) * light * (0.45 + 2.6 * smoothstep(0.20, 0.46, beam)); thick = 0.034; c = air;
		// Etwas Großes zieht hinter dem Wrack vorbei, an seiner Seite läuft Licht entlang
		let way = (fract(t / 64.0 + 0.22) * 2.0 - 1.0) * 1.35; let q0 = vec2f(atan2(d.x, -d.z) - way, d.y - 0.16 + 0.03 * sin(t * 0.13)); let y = q0.y + 0.030 * sin(q0.x * 4.0 - t * 0.45); let along = q0.x / 0.80;
		let girth = 0.155 * sqrt(sat(1.0 - along * along)) * (0.55 + 0.45 * smoothstep(-1.0, 0.45, along)); let tail = smoothstep(-0.78, -1.05, along) * 0.13 * (0.6 + 0.4 * sin(t * 0.45)); let fin = 0.10 * sat(1.0 - abs(along - 0.05) * 5.0);
		let skin = smoothstep(0.022, -0.022, abs(y) - max(girth, tail * step(-1.12, along)) - fin * step(y, 0.0)) * step(abs(along), 1.12); c *= 1.0 - 0.80 * skin;
		let spot = vec2f(q0.x * 24.0, (y + 0.02) * 24.0); let pulse = pow(0.5 + 0.5 * sin(t * 1.1 - floor(spot.x) * 0.42), 5.0); c += vec3f(0.07, 0.62, 0.55) * skin * step(abs(along), 0.94) * (smoothstep(0.24, 0.05, length(vec2f(fract(spot.x) - 0.5, spot.y))) * (0.05 + 0.9 * pulse) + 0.045 * pulse * exp(-abs(spot.y) * 1.1));
		let h = groundHit(o, d, 1.0, 90.0);
		if (h > 0.0) { tb = h; let q = o + d * h; let n = groundNormal(q.xz, 0.3); let g = soft3(vec3f(q.xz * 0.12, 0.2)); let ca = pow(1.0 - abs(soft3(vec3f(q.xz * 0.055 + t * 0.006, t * 0.012)).x * 2.0 - 1.0), 7.0); c = vec3f(0.10, 0.22, 0.20) * (0.45 + 0.7 * g.y) * (0.10 + 0.9 * sat(n.y)) * (0.16 + 0.75 * ca); }
	}
	var far = tb; viewFar = min(tb, grazed);
	if (m >= 0.0 && s < tb) {
		far = s; var n = shipNormal(p, 0.0015 + s * 0.0006); let grime = soft3(p * vec3f(0.23, 0.05, 0.23)); let fine = soft3(p * 0.9); let back = -d;
		var ao = 1.0; for (var i = 1; i < 4; i++) { let h = 0.09 * f32(i * i); ao -= (h - ship(p + n * h).x) / h * 0.26; } ao = clamp(ao, 0.14, 1.0);
		// Anstrich je Stoff
		var alb = vec3f(0.14, 0.12, 0.09); var gloss = 0.15;
		if (m == 0.0) { alb = vec3f(0.115, 0.105, 0.095) * (0.75 + 0.5 * step(0.05, abs(cellAt(p.x, 1.1)) ) * step(0.04, abs(cellAt(p.z, 2.6)))); }
		else if (m == 1.0) { alb = mix(vec3f(0.50, 0.50, 0.47), vec3f(0.17, 0.075, 0.035), smoothstep(0.57, 0.72, grime.x * 0.6 + grime.w * 0.4)); }
		else if (m == 2.0) { alb = vec3f(0.055, 0.055, 0.060); }
		else if (m == 3.0) { alb = vec3f(0.060, 0.125, 0.085); }
		else if (m == 5.0) { alb = mix(mix(vec3f(0.24, 0.055, 0.035), vec3f(0.05, 0.11, 0.17), step(0.0, p.x)), vec3f(0.16, 0.13, 0.05), step(p.z, -26.0) * step(p.x, 0.0)) * (0.72 + 0.28 * smoothstep(0.02, 0.05, abs(cellAt(p.x, 0.28)))); }
		else if (m == 6.0) { alb = vec3f(0.30, 0.27, 0.22); }
		else if (m == 7.0) { alb = mix(vec3f(0.235, 0.085, 0.050), vec3f(0.115, 0.115, 0.12), smoothstep(0.50, 0.58, grime.x)) * (0.8 + 0.3 * fine.z); gloss = 0.3; }
		var li = vec3f(0.0); if (m == 5.0) { let k = cellAt(p.x, 0.28) / 0.14; n = normalize(n + vec3f(sign(k) * smoothstep(0.30, 0.42, abs(k)) * smoothstep(0.78, 0.66, abs(k)) * 0.7 * abs(n.z), 0.0, 0.0)); }
		if (era == 0) {
			var la = array<vec3f, 3>(vec3f(-12.5, 10.5, -21.0), vec3f(12.6, 13.0, -42.0), vec3f(5.6, 6.4, -3.6)); var pw = array<f32, 3>(190.0, 260.0, 20.0);
			for (var i = 0; i < 3; i++) { let v = la[i] - p; let l2 = dot(v, v); let l = v / sqrt(l2); var k = sat(dot(n, l)) * pw[i] / (l2 + 3.0); if (i == 0 && k > 0.002) { k *= clearTo(p + n * 0.03, l, sqrt(l2), 14.0); } let hv = normalize(l + back); li += vec3f(1.0, 0.62, 0.31) * k * (1.0 + gloss * 4.0 * pow(sat(dot(n, hv)), 22.0)); }
			let v = WELD - p; let l2 = dot(v, v); li += vec3f(0.55, 0.74, 1.0) * arcLight(t) * 60.0 * sat(dot(n, v / sqrt(l2)) * 0.8 + 0.2) / (l2 + 0.6);
			let u = vec3f(sign(p.x) * 6.75, 2.38, p.z - cellAt(p.z + 1.0, 6.0)) - p; let u2 = dot(u, u); li += vec3f(1.0, 0.63, 0.30) * 5.0 * sat(dot(n, u / sqrt(u2))) / (u2 + 0.5);
			li += vec3f(0.050, 0.038, 0.032) * ao * (0.6 + 0.4 * n.y); c = alb * li * (0.45 + 0.55 * ao); if (m == 4.0) { c = vec3f(9.0, 5.6, 2.6); }
			if (p.y < 0.05 && abs(p.x) < 7.0) { c += alb * vec3f(1.0, 0.50, 0.19) * 2.1 * exp(p.y * 0.9) * sat(0.4 - n.y * 0.5); }
		} else if (era == 1) {
			let sky = mix(vec3f(0.060, 0.072, 0.080), vec3f(0.23, 0.27, 0.30), 0.5 + 0.5 * n.y) + vec3f(0.6, 0.75, 1.0) * bolt(t) * (0.5 + 0.5 * n.y) * 1.2; c = alb * 0.55 * sky * ao;
			let rip = soft3(vec3f(p.xz * 0.55 + t * 0.02, t * 0.11)); let r = reflect(d, normalize(n + vec3f(rip.x - 0.5, 0.0, rip.z - 0.5) * 0.34)); let fr = (0.03 + 0.97 * pow(1.0 - sat(dot(n, back)), 5.0)) * (0.25 + 0.75 * smoothstep(0.35, 0.65, fine.x)); var up = mix(vec3f(0.10, 0.12, 0.13), vec3f(0.040, 0.050, 0.060), sat(r.y)) * ao;
			// Die nassen Flächen spiegeln die hellen Fenster der Brücke
			let to = (-55.5 - p.z) / min(r.z, -0.01); let hit = p + r * to; up += vec3f(1.0, 0.62, 0.28) * 1.3 * smoothstep(3.4, 0.0, abs(hit.y - 7.4)) * smoothstep(9.5, 2.5, abs(hit.x)) * step(r.z, -0.2) * smoothstep(0.3, 0.6, rip.y); c += up * fr * select(0.35, 1.0, n.y > 0.6);
			let v = vec3f(0.0, 8.6, -18.9) - p; let l2 = dot(v, v); c += alb * vec3f(1.0, 0.70, 0.40) * 13.0 * sat(dot(n, v / sqrt(l2))) / (l2 + 2.0) * ao;
		} else if (era == 2) {
			let snow = sat(smoothstep(0.30, 0.62, n.y + (grime.x - 0.5) * 0.7) + select(0.0, 1.0, m == 10.0)); alb = mix(mix(alb, vec3f(0.34, 0.42, 0.48), 0.45), vec3f(0.70, 0.76, 0.82) * (0.85 + 0.25 * fine.z), snow); let ice = select(0.0, 1.0, m == 8.0) * (1.0 - snow);
			let k = sat(dot(n, MOON)); var sh = 0.0; if (k > 0.0) { sh = clearTo(p + n * 0.03, MOON, 26.0, 9.0); }
			li = vec3f(0.42, 0.56, 0.82) * 1.15 * k * sh + (vec3f(0.020, 0.088, 0.066) * (0.55 + 0.45 * n.y) + vec3f(0.018, 0.026, 0.042)) * ao;
			let v = vec3f(0.0, 7.4, -54.6) - p; let l2 = dot(v, v); li += vec3f(1.0, 0.56, 0.22) * 10.0 * sat(dot(n, v / sqrt(l2))) / (l2 + 4.0); c = alb * li;
			// Die Wächte über dem Fenster sieht man von unten, im eigenen Schatten. Hell wirkte sie wie ein Stück Himmel, und das Polarlicht riss an ihr ab
			if (m == 10.0 && p.z > -1.2 && p.y > 2.9) { c *= 0.22 + 0.78 * sat(n.y); }
			if (ice > 0.0) {
				let r = reflect(d, n); let fr = 0.04 + 0.96 * pow(1.0 - sat(dot(n, back)), 4.0); let thru = normalize(d - n * 0.35);
				c = mix(vec3f(0.10, 0.16, 0.19) * li * 1.4 + (vec3f(0.006, 0.014, 0.022) + curtain(thru) * 0.45) * 0.8, curtain(vec3f(r.x, abs(r.y), -abs(r.z))) + vec3f(0.02, 0.03, 0.05), fr) + vec3f(0.75, 0.86, 1.0) * (pow(sat(dot(r, MOON)), 60.0) * 1.6 + 0.10 * pow(1.0 - sat(dot(n, back)), 3.0));
			} else { c += vec3f(0.55, 0.70, 0.95) * pow(1.0 - sat(dot(n, back)), 4.0) * sat(dot(d, MOON) * 1.3) * 0.16 * ao * sh; }
		} else {
			alb = mix(vec3f(0.070, 0.095, 0.060), vec3f(0.16, 0.115, 0.065), smoothstep(0.42, 0.66, grime.x)) * (0.6 + 0.8 * fine.w); if (m == 9.0) { alb = mix(alb, vec3f(0.070, 0.15, 0.055), 0.5); }
			let ca = pow(1.0 - abs(soft3(vec3f(p.xz * 0.055 + t * 0.006, t * 0.012)).x * 2.0 - 1.0), 7.0); li = vec3f(0.17, 0.60, 0.58) * (0.16 + 0.84 * sat(n.y)) * (0.30 + 1.5 * ca) + vec3f(0.012, 0.055, 0.060); c = alb * li * ao + vec3f(0.01, 0.05, 0.05) * pow(1.0 - sat(dot(n, back)), 3.0) * ao;
		}
		c += vec3f(1.0, 0.55, 0.20) * lamplit(p) * 1.7;
	}
	// Gischt steigt an der Bordwand auf
	if (era == 1) {
		for (var i = 0; i < 2; i++) {
			let side = f32(i) * 2.0 - 1.0; let h = (side * 7.5 - o.x) / (d.x + 1e-5); if (h < 0.5 || h > far) { continue; } let q = o + d * h; if (q.z > -3.0 || q.z < -62.0) { continue; }
			let beat = t * 0.115 + side * 0.23 + 0.011 * q.z; let k = fract(beat); let id = floor(beat); let at = -12.0 - 30.0 * hash21(vec2f(id, side)); let rise = 7.5 * sin(min(k * 5.5, PI)) * exp(-k * 1.8) * exp(-pow(abs(q.z - at) / 7.5, 2.0));
			let n = soft3(vec3f(q.z * 0.05 + k * 0.10, q.y * 0.05 - k * 0.9 + 0.3 * side, id * 0.37)); let n2 = soft3(vec3f(q.z * 0.17 + k * 0.2, q.y * 0.15 - k * 1.7, id * 0.7)); let a = smoothstep(0.0, 1.0, (rise - q.y + 0.6) * 0.34 + (n.x - 0.5) * 3.4 + (n2.y - 0.5) * 2.1 - 0.35) * step(0.02, rise);
			c = mix(c, (vec3f(0.34, 0.385, 0.40) + vec3f(0.5, 0.6, 0.9) * bolt(t) * 0.5) * (0.62 + 0.6 * n2.y), a * 0.82);
		}
	}
	c = mix(c, air, 1.0 - exp(-far * thick));
	if (era == 0) {
		c += vec3f(1.0, 0.60, 0.28) * (veil(o, d, vec3f(-12.5, 10.5, -21.0), far) * 0.042 + veil(o, d, vec3f(12.6, 13.0, -42.0), far) * 0.075 + veil(o, d, vec3f(0.0, -3.0, -8.6), far) * 0.030);
		for (var i = 0; i < 18; i++) {
			// Lichterkette: je Lampe ein kleiner Hof im Dunst
			let at = vec3f((f32(i & 1) * 2.0 - 1.0) * 6.75, 2.38, -4.0 - 6.0 * f32(i >> 1u)); let q = at - o; let x = dot(q, d); if (x > far + 0.3) { continue; } let l = length(q - d * x) / x; c += vec3f(1.0, 0.63, 0.28) * (0.00016 / (l * l + 0.00006) + 0.0016 / (l + 0.012)) * exp(-x * 0.02);
		}
		let see = select(0.0, 1.0, far > length(WELD - o) - 0.5); let v = veil(o, d, WELD, far); c += vec3f(0.50, 0.70, 1.0) * arcLight(t) * (v * 0.030 + see * min(v * v * v * 0.0016, 24.0));
		// Funken fallen von der Schweißstelle
		if (see > 0.5 && dot(d, normalize(WELD - vec3f(0.0, 1.1, 0.0) - o)) > 0.975) {
			for (var i = 0; i < 26; i++) {
				let fi = f32(i); let life = 0.55 + 0.5 * hash21(vec2f(fi, 2.0)); let k = fract(t / life + fi * 0.381); let g = floor(t / life + fi * 0.381); if (fract((t - k * life) * 0.19) < 0.38) { continue; }
				let v0 = (vec3f(hash21(vec2f(g, fi)), hash21(vec2f(fi, g + 3.0)), hash21(vec2f(g + 5.0, fi))) - vec3f(0.5, 0.35, 0.5)) * vec3f(5.0, 3.0, 5.0); let a = k * life; let e = a + 0.03; let q = WELD + v0 * a + vec3f(0.0, -4.4 * a * a, 0.0); let b = WELD + v0 * e + vec3f(0.0, -4.4 * e * e, 0.0); if (q.y < 0.0) { continue; }
				c += vec3f(1.0, 0.66, 0.30) * 9.0 * (1.0 - k) * smoothstep(0.030, 0.006, rodTo(o + d * dot(q - o, d), q, b, 0.0));
			}
		}
		c += vec3f(1.0, 0.66, 0.38) * 0.10 * motes(o, d, far, 0.006, vec2f(0.05, -0.02), 0.45, 1.0);
	} else if (era == 1) {
		c += vec3f(0.17, 0.20, 0.215) * (motes(o, d, far, 0.011, vec2f(-2.4, -9.0), 0.12, 9.0) * 0.55 + motes(o + vec3f(3.0, 0.0, 0.0), d, far, 0.010, vec2f(-2.1, -8.0), 0.12, 9.0) * 0.45); c += vec3f(1.0, 0.68, 0.36) * veil(o, d, vec3f(0.0, 8.6, -18.9), far) * 0.022;
		c *= 1.0 - 0.16 * sat(wet); c += vec3f(0.22, 0.26, 0.28) * smoothstep(0.6, 1.0, wet) * 0.12;
	} else if (era == 2) {
		c += vec3f(1.0, 0.55, 0.22) * veil(o, d, vec3f(0.0, 7.4, -55.0), far) * 0.030; c += vec3f(0.34, 0.44, 0.58) * motes(o, d, far, 0.012, vec2f(0.55, -0.42), 0.30, 1.0);
	} else {
		c += vec3f(0.07, 0.24, 0.235) * motes(o, d, far, 0.009, vec2f(0.02, 0.035), 0.35, 1.0);
	}
	return c;
}
`}),"./shaders/photos.wgsl":t};function r(e,t={}){let r=/* @__PURE__ */ new Set,i=e=>{if(r.has(e))return``;r.add(e);let t=n[`./shaders/${e}.wgsl`];if(t===void 0)throw Error(`Shader ${e} fehlt`);return t.replace(/^#include "(.+)"$/gm,(e,t)=>i(t))},a=i(e);for(let[e,n]of Object.entries(t))a=a.replaceAll(`$${e}`,String(n));return a}var i=class extends Error{},a=class e{device;features;vendor;onLost=()=>{};onError=e=>console.error(e);ids=/* @__PURE__ */ new WeakMap;nextId=1;groups=/* @__PURE__ */ new Map;modules=/* @__PURE__ */ new Map;constructor(e,t){this.device=e,this.features=new Set(e.features),this.vendor=`${t.info?.vendor??``} ${t.info?.architecture??``}`.trim(),e.lost.then(e=>{e.reason!==`destroyed`&&this.onLost(e.message)}),e.addEventListener(`uncapturederror`,e=>this.onError(e.error.message))}static async open(){if(!navigator.gpu)throw new i(`navigator.gpu`);let t=await navigator.gpu.requestAdapter({powerPreference:`high-performance`});if(!t)throw new i(`adapter`);let n=[`float32-filterable`,`rg11b10ufloat-renderable`,`timestamp-query`,`bgra8unorm-storage`],r=t.limits,a=await t.requestDevice({requiredFeatures:n.filter(e=>t.features.has(e)),requiredLimits:{maxStorageBuffersPerShaderStage:Math.min(10,r.maxStorageBuffersPerShaderStage),maxStorageTexturesPerShaderStage:Math.min(8,r.maxStorageTexturesPerShaderStage),maxStorageBufferBindingSize:Math.min(536870912,r.maxStorageBufferBindingSize),maxBufferSize:Math.min(536870912,r.maxBufferSize),maxTextureDimension2D:Math.min(16384,r.maxTextureDimension2D)}});return new e(a,t)}done=()=>this.device.queue.onSubmittedWorkDone();async exact(){let e=1/0;for(let t=0;t<3;t++){this.device.queue.submit([this.device.createCommandEncoder().finish()]);let t=performance.now();await this.done(),e=Math.min(e,performance.now()-t)}return e<8}has(e){return this.features.has(e)}module(e,t={}){let n=e+JSON.stringify(t),i=this.modules.get(n);return i||(i=this.device.createShaderModule({label:e,code:r(e,t)}),this.modules.set(n,i)),i}layout(e,t,n){let r=n.map((e,n)=>{let r={binding:n,visibility:t};if(e===`uniform`)r.buffer={type:`uniform`};else if(e===`read`)r.buffer={type:`read-only-storage`};else if(e===`rw`)r.buffer={type:`storage`};else if(e===`tex`)r.texture={sampleType:`float`};else if(e===`tex-array`)r.texture={sampleType:`float`,viewDimension:`2d-array`};else if(e===`tex-3d`)r.texture={sampleType:`float`,viewDimension:`3d`};else if(e===`tex-raw`)r.texture={sampleType:`unfilterable-float`};else if(e===`tex-uint`)r.texture={sampleType:`uint`};else if(e===`depth`)r.texture={sampleType:`depth`};else if(e===`depth-array`)r.texture={sampleType:`depth`,viewDimension:`2d-array`};else if(e===`sampler`)r.sampler={type:`filtering`};else if(e===`sampler-raw`)r.sampler={type:`non-filtering`};else if(e===`sampler-shadow`)r.sampler={type:`comparison`};else{let[t,n]=e.split(`:`);r.storageTexture={access:`write-only`,format:n,viewDimension:t===`out-3d`?`3d`:t===`out-array`?`2d-array`:`2d`}}return r});return this.device.createBindGroupLayout({label:e,entries:r})}id(e){let t=this.ids.get(e);return t===void 0&&this.ids.set(e,t=this.nextId++),t}group(e,t){let n=String(this.id(e));for(let e of t)n+=`,`+(`buffer`in e?`${this.id(e.buffer)}+${e.offset}+${e.size}`:this.id(e));let r=this.groups.get(n);return r||(this.groups.size>2e3&&this.groups.clear(),r=this.device.createBindGroup({layout:e,entries:t.map((e,t)=>({binding:t,resource:`usage`in e?{buffer:e}:e}))}),this.groups.set(n,r)),r}compute(e,t,n=`main`,r){return this.device.createComputePipelineAsync({label:`${e}:${n}`,layout:this.device.createPipelineLayout({bindGroupLayouts:t}),compute:{module:this.module(e),entryPoint:n,constants:r}})}buffer(e,t,n){return this.device.createBuffer({label:e,size:Math.max(16,Math.ceil(t/16)*16),usage:n})}bufferWith(e,t,n){let r=this.buffer(e,t.byteLength,n|GPUBufferUsage.COPY_DST);return this.device.queue.writeBuffer(r,0,t),r}texture(e,t,n,r,i,a={},o=1){return this.device.createTexture({label:e,format:t,size:[Math.max(1,n),Math.max(1,r),o],usage:i,...a})}};let o=e=>e,s={photo:`lack`,size:1.7,pattern:`naht`,every:2.4,flags:5},c={photo:`lack`,size:1.1,flags:3},l=(e,t,n=.35)=>({skin:e,color:t,rough:.5,dirt:n,flags:256}),u={photo:`lack`,size:.5,rough:.46,wear:1,rust:.12,dirt:.9,flags:515},d={rough:.5,flags:18},f=o({wall:{...s,color:`#b9c1b6`,below:`#48655f`,rough:.42,wear:.35,rust:.42,dirt:.6},wallWarm:{...s,color:`#d2c8ae`,below:`#4a5d64`,rough:.4,wear:.25,rust:.28,dirt:.45},wallHold:{...s,color:`#a8a796`,below:`#4f5b4d`,every:2.8,rough:.52,wear:.5,rust:.6,dirt:.75},wallEngine:{...s,color:`#a3b09d`,below:`#3b5648`,every:2.6,rough:.38,wear:.4,rust:.4,dirt:.8},ceiling:{...s,color:`#c9ccc2`,rough:.5,wear:.2,rust:.42,dirt:.5,flags:1},frame:{...c,color:`#a5aea3`,rough:.44,wear:.5,rust:.45,dirt:.65,flags:1},frameDark:{...c,color:`#3a4545`,rough:.44,wear:.5,rust:.45,dirt:.6,flags:1},tread:{photo:`riffel`,size:1,color:`#4b5250`,rough:.46,wear:.5,rust:.45,dirt:.9,flags:9},deck:{photo:`platten`,size:2.4,color:`#4f4a44`,rough:.52,wear:.4,rust:.5,dirt:.8,flags:9},lino:{photo:`gummi`,size:.8,contrast:.55,color:`#5a4636`,rough:.36,grit:.5,dirt:.8,bump:.12,flags:8},linoGreen:{photo:`gummi`,size:.8,contrast:.6,color:`#34493d`,rough:.34,grit:.5,dirt:.85,bump:.12,flags:8},planks:{photo:`dielen`,size:2.2,contrast:.55,color:`#7c6750`,rough:.55,dirt:.6,flags:8},deckWood:{photo:`decksholz`,size:1.5,color:`#7d6c57`,rough:.66,dirt:.6,flags:8},wood:{photo:`bohlen`,size:.8,contrast:.8,color:`#6e4526`,rough:.34,dirt:.5,bump:.4,flags:2},crate:{photo:`bohlen`,size:1.7,color:`#a4845a`,rough:.76,dirt:.55},board:{photo:`bohlen`,size:1.7,color:`#9a8262`,rough:.72,dirt:.5},console:{photo:`lack`,size:.55,color:`#27302d`,rough:.4,wear:.3,rust:.04,dirt:.5,bump:.5,flags:3},steel:{photo:`stahl`,size:.9,color:`#8f9192`,rough:.36,metal:1,rust:.2,dirt:.45,flags:2},chrome:{photo:`stahl`,size:.7,contrast:.35,grit:.5,color:`#d4d6d8`,rough:.16,metal:1,dirt:.25,bump:.3,flags:2},cladding:{photo:`stahl`,size:1.3,contrast:.5,color:`#a3a5a2`,rough:.44,metal:1,rust:.12,dirt:.75,bump:.5,flags:2},cast:{photo:`guss`,size:.55,color:`#4b4d4f`,rough:.5,metal:1,rust:.3,dirt:.6,flags:2},brass:{photo:`stahl`,size:.5,contrast:.55,color:`#b58c48`,rough:.3,metal:1,dirt:.7,bump:.6,flags:2},copper:{photo:`stahl`,size:.5,contrast:.7,color:`#a35f3e`,rough:.36,metal:1,dirt:.7,bump:.6,flags:2},red:{...c,color:`#8f281c`,rough:.36,wear:.5,rust:.4,dirt:.55},yellow:{...c,color:`#c28a1f`,rough:.4,wear:.55,rust:.45,dirt:.65},green:{...c,color:`#3c6049`,rough:.38,wear:.45,rust:.38,dirt:.65},blue:{...c,color:`#2d4e66`,rough:.38,wear:.45,rust:.38,dirt:.65},white:{...c,color:`#d2d2c8`,rough:.36,wear:.35,rust:.4,dirt:.55},black:{photo:`gummi`,size:.5,contrast:.5,color:`#1b1c1e`,rough:.5,dirt:.45,bump:.4,flags:2},rubber:{photo:`gummi`,size:.6,color:`#232324`,rough:.72,dirt:.6,flags:2},leather:{photo:`leder`,size:.3,color:`#553421`,rough:.48,dirt:.6,flags:2},hide:{photo:`leder`,size:.2,contrast:1.1,color:`#2e2019`,rough:.55,dirt:.8,flags:2},glove:{photo:`leder`,size:.14,contrast:1.2,color:`#543821`,rough:.66,grit:1.2,dirt:1,bump:1.2,flags:514},suit:{photo:`segeltuch`,size:.2,color:`#574a35`,rough:.86,dirt:1.1,flags:2},patch:{photo:`segeltuch`,size:.14,contrast:1.2,color:`#33291c`,rough:.8,dirt:.9,flags:2},lead:{photo:`guss`,size:.3,contrast:.7,color:`#6d6f70`,rough:.5,metal:.7,dirt:.5,bump:.5,flags:2},suitOrange:{photo:`drillich`,size:.16,contrast:.8,color:`#914a26`,rough:.82,dirt:1,flags:2},oilskin:{photo:`gummi`,size:.3,contrast:.5,color:`#b47f1c`,rough:.42,grit:.8,dirt:.75,bump:.5,flags:2},cloth:{photo:`drillich`,size:.3,color:`#64727e`,rough:.9,dirt:.4,flags:2},clothWarm:{photo:`strick`,size:.22,color:`#963527`,rough:.9,dirt:.35,flags:2},navy:{photo:`strick`,size:.2,color:`#1e2a3e`,rough:.9,dirt:.25,flags:2},hair:{photo:`segeltuch`,size:.1,pattern:`seil`,every:.14,color:`#6a4124`,rough:.5,dirt:.2,flags:2},sheet:{photo:`drillich`,size:.5,contrast:.4,color:`#cfcbbd`,rough:.9,dirt:.45,flags:2},paper:{photo:`gummi`,size:.7,contrast:.2,grit:.3,color:`#d4c9ab`,rough:.85,dirt:.45,bump:.1},rope:{photo:`segeltuch`,size:.15,contrast:.6,pattern:`seil`,every:.25,color:`#9c8258`,rough:.92,dirt:.6},cable:{photo:`gummi`,size:.3,contrast:.5,color:`#1f2022`,rough:.5,dirt:.55,bump:.4},wrap:{photo:`segeltuch`,size:.11,contrast:.4,color:`#b4b0a1`,rough:.8,dirt:.85,bump:.6},ice:{photo:`eis`,size:2.4,color:`#8fb4c2`,rough:.14,grit:.6,bump:.35,flags:2066},snow:{color:`#d9e2e8`,rough:.72,flags:4112},growth:{photo:`moder`,size:.8,pattern:`bewuchs`,every:.9,color:`#3c5544`,rough:.72,dirt:.4,flags:18},water:{color:`#1c6a80`,rough:.05,glow:.9,flags:8208},sea:{color:`#071014`,rough:.06,flags:80},skin:{photo:`leder`,size:.05,contrast:.22,color:`#cb9b82`,below:`#a65a4e`,rough:.62,dirt:.15,bump:.22,flags:34},lips:{photo:`leder`,size:.06,contrast:.3,color:`#8a4a3e`,rough:.42,bump:.2,flags:34},eye:{color:`#d3cdc4`,rough:.1,flags:2},wool:{photo:`strick`,size:.09,contrast:1.2,color:`#5c2320`,rough:.95,dirt:.35,bump:1.2,flags:2},glass:{photo:`stahl`,size:.8,contrast:.2,grit:.25,color:`#0c1214`,rough:.07,dirt:.2,bump:.05,flags:2},lampWarm:{...d,color:`#ffc183`,glow:22},lampCold:{...d,color:`#dcebff`,glow:18},lampRed:{...d,color:`#ff3a22`,glow:14},lampGreen:{...d,color:`#58ff9a`,glow:12},glowBlue:{color:`#46c4ff`,rough:.4,glow:1.7,flags:146},glowRed:{color:`#ff3210`,rough:.4,glow:1.5,flags:146},gaze:{color:`#ff9a4c`,rough:.08,glow:1.5,flags:146},glowFire:{...d,color:`#ff8a3a`,rough:.4,glow:16},sign:{...c,color:`#dcd8c6`,rough:.45,wear:.4,rust:.4,dirt:.6},toolGreen:{...u,color:`#4b5246`},toolRed:{...u,color:`#6e1d14`,wear:.8},gun:{photo:`guss`,size:.2,contrast:.7,color:`#34383c`,rough:.36,metal:1,rust:.05,dirt:.5,bump:.5,flags:514},gunSteel:{photo:`stahl`,size:.3,contrast:.45,color:`#9a9c9d`,rough:.36,metal:1,rust:.04,dirt:.45,bump:.8,flags:514},gunBrass:{photo:`stahl`,size:.3,contrast:.5,color:`#b88f4e`,rough:.3,metal:1,dirt:.6,bump:.6,flags:514},gunGrip:{photo:`leder`,size:.11,contrast:.9,color:`#2b1c14`,rough:.5,dirt:.6,flags:514},thread:{photo:`segeltuch`,size:.05,contrast:.4,color:`#b39a6c`,rough:.9,dirt:.5,flags:2},hose:{photo:`segeltuch`,size:.05,contrast:.9,color:`#171614`,rough:.72,dirt:.5,bump:.7,flags:2},knit:{photo:`strick`,size:.12,color:`#2a2d31`,rough:.92,dirt:.3,flags:2},concrete:{photo:`beton`,size:2.2,color:`#85827c`,rough:.85,dirt:.7,flags:8},barrelSkin:l(`barrel`,`#80302a`),drumSkin:l(`drum`,`#4a6078`),crateSkin:l(`crate`,`#6a5c3e`),lampSkin:l(`lamp`,`#66645a`),safetySkin:l(`safety`,`#85533f`),machineSkin:l(`machine`,`#5a4c3c`),rackSkin:l(`rack`,`#747067`),radioSkin:l(`radio`,`#706e5d`),radioDial:{...l(`radio`,`#c8763c`),glow:1.6},instrumentSkin:l(`instrument`,`#948e7a`,.2),deskSkin:l(`desk`,`#6e5f52`),toolSkin:l(`tool`,`#665347`),bridgeSkin:l(`bridge`,`#3c3831`),chestSkin:l(`chest`,`#724a2e`),pipeSkin:l(`pipe`,`#4b4340`),iris:{color:`#7d9a94`,rough:.07,flags:2},pupil:{color:`#040405`,rough:.07,flags:2},strand:{color:`#694b33`,rough:.46,flags:2},cap:{photo:`strick`,size:.07,contrast:.8,color:`#8d8371`,rough:.95,dirt:.2,bump:.8,flags:2},greatcoat:{photo:`segeltuch`,size:.16,contrast:.7,color:`#26303f`,rough:.94,dirt:.2,bump:1.1,flags:2},joinery:{photo:`bohlen`,size:.8,contrast:.85,color:`#7a4c29`,rough:.36,dirt:.5,bump:.4},signLit:{...d,color:`#e9efff`,glow:1.5},treadYellow:{photo:`riffel`,size:1,color:`#a87c1c`,rough:.46,wear:.95,rust:.3,dirt:.95,flags:9},signalBlue:{...c,color:`#1a66a8`,rough:.38,wear:.4,rust:.34,dirt:.5},reseda:{...c,color:`#7f8c74`,rough:.34,wear:.42,rust:.28,dirt:.85},lampAmber:{...d,color:`#ff9326`,glow:20},iceOld:{photo:`eis`,size:2.4,color:`#8fb4c2`,rough:.14,grit:.6,bump:.35,dirt:1,flags:2066},coal:{color:`#ff6a24`,rough:.55,glow:2.4,flags:146},helmYellow:{...u,color:`#b0831c`,wear:.9},blackIce:{color:`#050b10`,rough:.07,flags:16},face:{photo:`leder`,size:.05,contrast:.22,color:`#cb9b82`,below:`#a65a4e`,rough:.62,dirt:.15,bump:.22,flags:16418}}),p=Object.keys(f);Object.fromEntries(p.map((e,t)=>[e,t])),p.map(e=>!!((f[e].flags??0)&6144));let m=`out:rgba16float`;function h(e){return{frame:e.layout(`frame`,7,[`uniform`,`sampler`,`sampler`,`sampler-shadow`,`tex-3d`]),scene:e.layout(`scene`,7,[`read`,`read`,`read`,`read`,`read`,`tex`,`tex`,`depth-array`]),solid:e.layout(`solid`,3,[`read`,`read`,`read`,`tex-array`,`tex-array`,`tex-array`,`tex-array`,`read`,`tex-array`,`tex-array`]),shadow:e.layout(`shadow`,3,[`read`,`read`,`uniform`]),gi:e.layout(`gi`,4,[`read`,`rw`,m,m]),cull:e.layout(`cull`,4,[`rw`]),ao:e.layout(`ao`,4,[`depth`,`tex`,m]),blur:e.layout(`blur`,4,[`tex`,m]),mirror:e.layout(`mirror`,4,[`tex`,`depth`,`tex`,m]),mirrorMix:e.layout(`mirrorMix`,4,[`tex`,`tex`,`tex`,`tex`,`depth`,m]),haze:e.layout(`haze`,4,[`read`,`tex-3d`,`out-3d:rgba16float`]),hazeSum:e.layout(`hazeSum`,4,[`tex-3d`,`out-3d:rgba16float`]),light:e.layout(`light`,4,[`read`,`tex`,`tex`,`depth`,`tex`,`tex`,`tex-3d`,m]),bitsMove:e.layout(`bitsMove`,4,[`rw`]),fwd:e.layout(`fwd`,3,[`read`,`tex`,`depth`,`tex-3d`,`tex-array`]),fwdX:e.layout(`fwdX`,3,[`read`,`tex`,`depth`,`tex-3d`,`tex-array`,`read`]),taa:e.layout(`taa`,4,[`tex`,`depth`,`tex`,`tex`,`read`,m]),bloom:e.layout(`bloom`,4,[`tex`,`tex`,m]),eye:e.layout(`eye`,4,[`tex`,`rw`]),final:e.layout(`final`,3,[`tex`,`tex`,`read`,`uniform`]),bake:e.layout(`bake`,4,[`uniform`,`out:rgba16float`,`out:rgba8unorm`]),bakeNormal:e.layout(`bake2`,4,[`uniform`,`tex`,`out:rgba8unorm`]),mip:e.layout(`mip`,4,[`tex`,`out:rgba8unorm`]),unpack:e.layout(`unpack`,4,[`tex`,`tex`,`out:rgba8unorm`,`out:rgba8unorm`]),noise:e.layout(`noise`,4,[`out-3d:rgba8unorm`])}}let g={arrayStride:32,attributes:[{shaderLocation:0,offset:0,format:`float32x3`},{shaderLocation:1,offset:12,format:`snorm16x4`},{shaderLocation:2,offset:20,format:`float32x2`},{shaderLocation:3,offset:28,format:`unorm8x4`}]},_={color:{srcFactor:`one`,dstFactor:`one-minus-src-alpha`},alpha:{srcFactor:`zero`,dstFactor:`one`}},v=(e,...t)=>e.device.createPipelineLayout({bindGroupLayouts:t});function y({g:e,L:t},n,r){let i=e.module(`gbuffer`);return e.device.createRenderPipelineAsync({label:`solid ${r}${n?` cut`:``}`,layout:v(e,t.frame,t.solid),vertex:{module:i,entryPoint:`vs`,buffers:[g]},fragment:{module:i,entryPoint:`fs`,constants:{CUT:+!!n,COLD:r},targets:[{format:`rgba8unorm`},{format:`rgba16float`},{format:`rg16float`}]},primitive:{topology:`triangle-list`,cullMode:`back`},depthStencil:{format:`depth32float`,depthWriteEnabled:!n,depthCompare:n?`equal`:`greater`}})}function b({g:e,L:t},n){let r=e.module(`shadow`);return e.device.createRenderPipelineAsync({label:n?`shadow cut`:`shadow`,layout:v(e,t.frame,t.shadow),vertex:{module:r,entryPoint:`vs`,buffers:[g]},fragment:n?{module:r,entryPoint:`fs`,targets:[]}:void 0,primitive:{topology:`triangle-list`,cullMode:`none`},depthStencil:{format:`depth32float`,depthWriteEnabled:!0,depthCompare:`greater`,depthBias:-2,depthBiasSlopeScale:-.7}})}function x({g:e,L:t},n,r,i){let a=e.module(n);return e.device.createRenderPipelineAsync({label:n,layout:v(e,t.frame,t.scene,r),vertex:{module:a,entryPoint:`vs`},fragment:{module:a,entryPoint:`fs`,targets:[{format:`rgba16float`,blend:i},...n===`pane`||n===`bits_draw`?[{format:`rg16float`,blend:_}]:[]]},primitive:{topology:`triangle-strip`},depthStencil:{format:`depth32float`,depthWriteEnabled:!1,depthCompare:n===`pane`?`greater`:`always`}})}function S({g:e,L:t,format:n}){let r=e.module(`final`);return{label:`final`,layout:v(e,t.frame,t.final),vertex:{module:r,entryPoint:`vs`},fragment:{module:r,entryPoint:`fs`,targets:[{format:n}]}}}let C={pane:e=>x(e,`pane`,e.L.fwdX),bitsDraw:e=>x(e,`bits_draw`,e.L.fwdX,_),blast:e=>x(e,`blast`,e.L.fwdX,_),bubble:e=>x(e,`bubble`,e.L.fwdX),mirror:({g:e,L:t})=>e.compute(`mirror`,[t.frame,t.scene,t.mirror]),light:({g:e,L:t,taps:n})=>e.compute(`light`,[t.frame,t.scene,t.light],`main`,{TAPS:n}),bake:({g:e,L:t})=>e.compute(`bake`,[t.bake],`shape`),shoot:({g:e,L:t})=>e.compute(`gi`,[t.frame,t.scene,t.gi],`shoot`),haze:({g:e,L:t})=>e.compute(`haze`,[t.frame,t.scene,t.haze]),solidIce:e=>y(e,!1,2),cutIce:e=>y(e,!0,2),solidCold:e=>y(e,!1,1),cutCold:e=>y(e,!0,1),solid:e=>y(e,!1,0),taa:({g:e,L:t})=>e.compute(`taa`,[t.frame,t.taa]),mirrorMix:({g:e,L:t})=>e.compute(`mirror_mix`,[t.frame,t.mirrorMix]),dis:({g:e,L:t})=>e.compute(`gi`,[t.frame,t.scene,t.gi],`mixDistance`),ao:({g:e,L:t})=>e.compute(`ao`,[t.frame,t.ao]),irr:({g:e,L:t})=>e.compute(`gi`,[t.frame,t.scene,t.gi],`mixIrradiance`),final:e=>e.g.device.createRenderPipelineAsync(S(e)),down:({g:e,L:t})=>e.compute(`bloom`,[t.frame,t.bloom],`down`),up:({g:e,L:t})=>e.compute(`bloom`,[t.frame,t.bloom],`up`),blur:({g:e,L:t})=>e.compute(`ao_blur`,[t.frame,t.blur]),bitsMove:({g:e,L:t})=>e.compute(`bits_move`,[t.frame,t.scene,t.bitsMove]),cut:e=>y(e,!0,0),bakeNormal:({g:e,L:t})=>e.compute(`bake_normal`,[t.bakeNormal]),hazeSum:({g:e,L:t})=>e.compute(`haze_sum`,[t.frame,t.hazeSum]),mip:({g:e,L:t})=>e.compute(`mip`,[t.mip]),mipColour:({g:e,L:t})=>e.compute(`mip`,[t.mip],`colour`),mipRelief:({g:e,L:t})=>e.compute(`mip`,[t.mip],`relief`),unpack:({g:e,L:t})=>e.compute(`unpack`,[t.unpack]),eye:({g:e,L:t})=>e.compute(`eye`,[t.frame,t.eye]),shadowCut:e=>b(e,!0),holes:function({g:e,L:t}){let n=e.module(`gbuffer`);return e.device.createRenderPipelineAsync({label:`holes`,layout:v(e,t.frame,t.solid),vertex:{module:n,entryPoint:`vs`,buffers:[g]},fragment:{module:n,entryPoint:`holes`,targets:[{format:`rgba8unorm`,writeMask:0},{format:`rgba16float`,writeMask:0},{format:`rg16float`,writeMask:0}]},primitive:{topology:`triangle-list`,cullMode:`back`},depthStencil:{format:`depth32float`,depthWriteEnabled:!0,depthCompare:`greater`}})},noise:({g:e,L:t})=>e.compute(`noise3d`,[t.noise]),shadow:e=>b(e,!1),cull:({g:e,L:t})=>e.compute(`cull`,[t.frame,t.scene,t.cull])};Object.keys(C);let w=null;onmessage=async e=>{let{name:t,taps:n,format:r}=e.data;try{w??=a.open().then(e=>({g:e,L:h(e)})),await C[t]({...await w,taps:n,format:r})}catch{}postMessage(t)}})();