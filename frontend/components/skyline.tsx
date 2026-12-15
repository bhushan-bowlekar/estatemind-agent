// Night city skyline drawn in SVG, used behind the login / signup pages.
// Three layers of buildings (far = faint, near = dark) with lit windows; a few
// windows twinkle (CSS, off when the user prefers reduced motion).
// Built from a seeded random generator, so it looks the same on every load
// and the server and browser render the same markup.

const W = 1600; // viewBox width
const H = 600; // viewBox height

/** Small deterministic random generator (mulberry32). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Building = { x: number; w: number; h: number; spire: boolean };
type Win = { x: number; y: number; twinkle: number | null };

function buildings(seed: number, minH: number, maxH: number, minW: number, maxW: number): Building[] {
  const r = rng(seed);
  const list: Building[] = [];
  let x = -20;
  while (x < W + 20) {
    const w = minW + r() * (maxW - minW);
    // now and then a tall tower
    const h = r() < 0.12 ? maxH * (1 + r() * 0.35) : minH + r() * (maxH - minH);
    list.push({ x, w, h, spire: h > maxH && r() < 0.6 });
    x += w + r() * 6;
  }
  return list;
}

function windows(list: Building[], seed: number, chance: number): Win[] {
  const r = rng(seed);
  const out: Win[] = [];
  for (const b of list) {
    for (let y = H - b.h + 12; y < H - 8; y += 14) {
      for (let x = b.x + 6; x < b.x + b.w - 8; x += 10) {
        if (r() < chance) out.push({ x, y, twinkle: r() < 0.06 ? Math.round(r() * 6000) : null });
      }
    }
  }
  return out;
}

function stars(seed: number, count: number) {
  const r = rng(seed);
  return Array.from({ length: count }, () => ({ x: r() * W, y: r() * H * 0.45, size: r() * 1.2 + 0.3, o: r() * 0.6 + 0.2 }));
}

const FAR = buildings(7, 120, 260, 40, 90);
const MID = buildings(21, 90, 220, 50, 110);
const NEAR = buildings(42, 50, 170, 60, 130);
const MID_WINDOWS = windows(MID, 3, 0.12);
const NEAR_WINDOWS = windows(NEAR, 5, 0.22);
const STARS = stars(11, 90);

function Layer({ list, fill }: { list: Building[]; fill: string }) {
  return (
    <g fill={fill}>
      {list.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={H - b.h} width={b.w} height={b.h} />
          {b.spire && <rect x={b.x + b.w / 2 - 1.5} y={H - b.h - 40} width={3} height={40} />}
        </g>
      ))}
    </g>
  );
}

function Windows({ list, fill, opacity }: { list: Win[]; fill: string; opacity: number }) {
  return (
    <g fill={fill} opacity={opacity}>
      {list.map((w, i) => (
        <rect
          key={i}
          x={w.x}
          y={w.y}
          width={4}
          height={6}
          rx={0.5}
          className={w.twinkle === null ? undefined : "skyline-twinkle"}
          style={w.twinkle === null ? undefined : { animationDelay: `${w.twinkle}ms` }}
        />
      ))}
    </g>
  );
}

export function Skyline({ className }: { className?: string }) {
  return (
    <div aria-hidden className={className}>
      {/* sky: deep green night with a soft glow over the city */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#021410] via-[#05271f] to-[#0a3a2e]" />
      <div className="skyline-glow absolute -bottom-1/4 left-1/2 h-[70%] w-[90%] -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
      >
        <g fill="#d1fae5">
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.size} opacity={s.o} />
          ))}
        </g>
        <circle cx={1280} cy={110} r={34} fill="#ecfdf5" opacity={0.85} />
        <circle cx={1280} cy={110} r={70} fill="#ecfdf5" opacity={0.06} />

        <Layer list={FAR} fill="#0f4a3c" />
        <Layer list={MID} fill="#0a3329" />
        <Windows list={MID_WINDOWS} fill="#a7f3d0" opacity={0.35} />
        <Layer list={NEAR} fill="#03160f" />
        <Windows list={NEAR_WINDOWS} fill="#fde68a" opacity={0.75} />
      </svg>
      {/* darken the bottom a little so the page text stays readable */}
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/40 to-transparent" />
    </div>
  );
}
