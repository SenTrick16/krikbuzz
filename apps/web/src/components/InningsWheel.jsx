import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

/* The innings as a 3D ground. Every ball flies out from the pitch in the order it was bowled,
   clockwise from the far side: one full turn is one full innings. How far and how high it
   travels is the runs it brought. The direction is time, not where the shot actually went. */

const R_ROPE = 4.5;
const R_STAND = 5.5;
const REACH = [0, 0.32, 0.5, 0.68, 1, 1, 1.12];
const TUBE_SEGMENTS = 40;
const TUBE_SIDES = 6;

function kindOf(b) {
  if (b.isWicket) return 'wicket';
  if (b.extraType === 'wide' || b.extraType === 'noball') return 'extra';
  if (b.runsBatter === 6) return 'six';
  if (b.runsBatter === 4) return 'four';
  return b.runsBatter + b.extras === 0 ? 'dot' : 'run';
}

export function buildWheel(balls, match) {
  const list = balls.filter(
    (b) => b.cycle === match.cycle && b.innings === match.innings,
  );
  const limit = match.oversLimit ?? 5;
  const firstIndex = new Map();
  list.forEach((b, i) => {
    if (!firstIndex.has(b.over)) firstIndex.set(b.over, i);
  });
  const current = list.length > 0 ? list[list.length - 1].over : 1;
  const legalInCurrent = list.filter((b) => b.over === current && b.isLegal).length;
  // Where overs not yet bowled will start, assuming six balls each.
  const nextStart = list.length + (list.length === 0 ? 0 : 6 - legalInCurrent);
  const startOf = (over) =>
    firstIndex.get(over) ??
    (list.length === 0 ? (over - 1) * 6 : nextStart + (over - current - 1) * 6);
  const slots = Math.max(limit * 6, startOf(limit) + 6, list.length);
  const angle = (slot) => (slot / slots) * Math.PI * 2;

  const overs = Array.from({ length: limit }, (_, i) => {
    const over = i + 1;
    const mine = list.filter((b) => b.over === over);
    return {
      over,
      start: angle(startOf(over)),
      mid: angle(startOf(over) + Math.max(6, mine.length) / 2),
      total: mine.reduce((s, b) => s + b.runsBatter + b.extras, 0),
      wickets: mine.filter((b) => b.isWicket).length,
      bowled: mine.length > 0,
    };
  });

  const flights = list.map((b, i) => {
    const runs = b.runsBatter + b.extras;
    const kind = kindOf(b);
    const grounded = kind === 'wicket' || runs === 0;
    return {
      seq: b.seq,
      kind,
      angle: angle(i + 0.5),
      reach: grounded ? 0 : (REACH[Math.min(runs, 6)] ?? 1) * R_ROPE,
      height: runs >= 6 ? 2.3 : runs >= 4 ? 0.2 : 0.3 + runs * 0.28,
    };
  });

  return { overs, flights, current };
}

const FALLBACK = {
  team: 'rgb(40, 110, 220)',
  chalk: 'rgb(246, 245, 235)',
  soft: 'rgb(190, 210, 190)',
  out: 'rgb(190, 40, 45)',
  pitch: 'rgb(230, 215, 180)',
  field: 'rgb(70, 130, 75)',
  stand: 'rgb(25, 38, 32)',
};

/** Resolves a CSS colour token (oklch) to an rgb() string three.js can parse. */
function readColor(el, name, fallback) {
  const raw = getComputedStyle(el).getPropertyValue(name).trim();
  if (!raw) return fallback;
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext('2d');
  if (!ctx) return fallback;
  ctx.fillStyle = fallback;
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${d[0] ?? 0}, ${d[1] ?? 0}, ${d[2] ?? 0})`;
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

function mix(a, b, t) {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

function flightColor(kind, p) {
  switch (kind) {
    case 'wicket':
      return p.out;
    case 'six':
      return p.chalk;
    case 'four':
      return p.team;
    case 'extra':
      return mix(p.soft, p.field, 0.3);
    case 'dot':
      return mix(p.soft, p.field, 0.45);
    default:
      return mix(p.team, p.chalk, 0.5);
  }
}

const dir = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r];

/** One scoring ball: a tube from the pitch to where it lands, with the ball on its tip. */
function Flight({ angle, reach, height, color, grow }) {
  const ball = useRef(null);
  const progress = useRef(grow ? 0 : 1);
  const invalidate = useThree((s) => s.invalidate);

  const { curve, geometry } = useMemo(() => {
    const [fx, fz] = dir(angle, 0.35);
    const [tx, tz] = dir(angle, reach);
    const from = new THREE.Vector3(fx, 0.06, fz);
    const to = new THREE.Vector3(tx, 0.09, tz);
    const peak = from.clone().lerp(to, 0.5);
    peak.y = height * 2;
    const c = new THREE.QuadraticBezierCurve3(from, peak, to);
    return {
      curve: c,
      geometry: new THREE.TubeGeometry(c, TUBE_SEGMENTS, 0.035, TUBE_SIDES, false),
    };
  }, [angle, reach, height]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const apply = (p) => {
    const eased = 1 - (1 - p) ** 3;
    geometry.setDrawRange(0, Math.ceil(eased * TUBE_SEGMENTS) * TUBE_SIDES * 6);
    if (ball.current) ball.current.position.copy(curve.getPoint(eased));
  };

  useLayoutEffect(() => {
    apply(progress.current);
    invalidate();
  });

  useFrame((_, delta) => {
    if (progress.current >= 1) return;
    progress.current = Math.min(1, progress.current + Math.min(delta, 0.05) * 1.5);
    apply(progress.current);
    invalidate();
  });

  return (
    <>
      <mesh geometry={geometry}>
        <meshLambertMaterial color={color} />
      </mesh>
      <mesh ref={ball}>
        <sphereGeometry args={[0.1, 20, 14]} />
        <meshLambertMaterial color={color} />
      </mesh>
    </>
  );
}

/** A dot ball or a wicket stays at the pitch: a small marker in its place on the clock. */
function Marker({ angle, color, wicket }) {
  const [x, z] = dir(angle, wicket ? 1.05 : 0.7);
  return (
    <group position={[x, 0, z]}>
      {wicket && (
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.5, 8]} />
          <meshLambertMaterial color={color} />
        </mesh>
      )}
      <mesh position={[0, wicket ? 0.62 : 0.1, 0]}>
        <sphereGeometry args={[wicket ? 0.15 : 0.06, 20, 14]} />
        <meshLambertMaterial color={color} />
      </mesh>
    </group>
  );
}

function Label({ text, color, position, size }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.font = '800 84px "Big Shoulders", "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, 128, 68);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text, color]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite position={position} scale={[size * 2, size, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

function Rig() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    camera.position.set(0, 8.5, 11);
    camera.zoom = Math.min(
      size.width / (R_STAND * 2 + 2.2),
      size.height / (R_STAND * 2 * 0.62 + 3.4),
    );
    camera.lookAt(0, 0.7, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, invalidate]);
  return null;
}

function Scene({ wheel, palette, turn, animate }) {
  const group = useRef(null);
  const settled = useRef(false);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    settled.current = true;
  }, []);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const diff = turn.current - g.rotation.y;
    if (Math.abs(diff) > 0.001) {
      g.rotation.y += animate
        ? diff * Math.min(1, Math.min(delta, 0.05) * 12)
        : diff;
      invalidate();
    }
  });

  return (
    <>
      <Rig />
      <ambientLight intensity={2.2} />
      <directionalLight position={[-5, 12, 7]} intensity={1.5} />
      <group ref={group}>
        {/* Stands, outfield, rope, inner ring and pitch */}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[R_STAND, R_STAND, 0.2, 72]} />
          <meshLambertMaterial color={palette.stand} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <cylinderGeometry args={[R_ROPE, R_ROPE, 0.12, 72]} />
          <meshLambertMaterial color={palette.field} />
        </mesh>
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R_ROPE, 0.04, 8, 96]} />
          <meshLambertMaterial color={palette.chalk} />
        </mesh>
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.18, 2.22, 72]} />
          <meshBasicMaterial color={mix(palette.chalk, palette.field, 0.55)} />
        </mesh>
        <mesh position={[0, 0.035, 0]}>
          <boxGeometry args={[0.42, 0.03, 1.5]} />
          <meshLambertMaterial color={palette.pitch} />
        </mesh>

        {wheel.overs.map((o) => {
          const [mx, mz] = dir(o.start, (R_ROPE + 1) / 2);
          const [lx, lz] = dir(o.mid, R_STAND - 0.5);
          return (
            <group key={o.over}>
              <mesh position={[mx, 0.028, mz]} rotation={[0, -o.start, 0]}>
                <boxGeometry args={[0.03, 0.01, R_ROPE - 1]} />
                <meshBasicMaterial color={mix(palette.chalk, palette.field, 0.5)} />
              </mesh>
              <Label
                text={String(o.over)}
                color={o.over === wheel.current ? palette.chalk : palette.soft}
                position={[lx, 0.3, lz]}
                size={0.5}
              />
            </group>
          );
        })}

        {wheel.flights.map((f) =>
          f.reach === 0 ? (
            <Marker
              key={f.seq}
              angle={f.angle}
              color={flightColor(f.kind, palette)}
              wicket={f.kind === 'wicket'}
            />
          ) : (
            <Flight
              key={f.seq}
              angle={f.angle}
              reach={f.reach}
              height={f.height}
              color={flightColor(f.kind, palette)}
              grow={animate && settled.current}
            />
          ),
        )}
      </group>
    </>
  );
}

class WheelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export default function InningsWheel({ balls, match }) {
  const stage = useRef(null);
  const turn = useRef(0);
  const drag = useRef(null);
  const kick = useRef(null);
  const [supported] = useState(hasWebGL);
  const [palette, setPalette] = useState(FALLBACK);
  const [animate, setAnimate] = useState(true);

  const team = match?.battingTeam || match?.scoreboard?.battingTeam || 'India';
  const wheel = useMemo(() => buildWheel(balls, match), [balls, match]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    setPalette({
      team: readColor(el, '--team', FALLBACK.team),
      chalk: readColor(el, '--chalk', FALLBACK.chalk),
      soft: readColor(el, '--chalk-soft', FALLBACK.soft),
      out: readColor(el, '--cherry', FALLBACK.out),
      pitch: readColor(el, '--pitch', FALLBACK.pitch),
      field: readColor(el, '--oval', FALLBACK.field),
      stand: readColor(el, '--board-raise', FALLBACK.stand),
    });
  }, [team]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setAnimate(!mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (!supported) return null;

  const setTurn = (value) => {
    turn.current = value;
    kick.current?.();
  };

  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, start: turn.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    setTurn(d.start + (e.clientX - d.x) * 0.008);
  };
  const endDrag = () => {
    drag.current = null;
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft') setTurn(turn.current - 0.25);
    else if (e.key === 'ArrowRight') setTurn(turn.current + 0.25);
    else if (e.key === 'Home') setTurn(0);
    else return;
    e.preventDefault();
  };

  const bowled = wheel.overs.filter((o) => o.bowled);
  const summary =
    bowled.length === 0
      ? 'No balls bowled yet this innings.'
      : `Runs per over this innings. ${bowled
          .map(
            (o) =>
              `Over ${o.over}: ${o.total}${o.wickets > 0 ? `, ${o.wickets} wicket${o.wickets > 1 ? 's' : ''}` : ''}`,
          )
          .join('. ')}. Use the left and right arrow keys to turn the ground.`;

  return (
    <section aria-label="Innings wheel" className="section-rule">
      <div className="section-head">
        <h2>Innings wheel</h2>
        <span>Drag to turn</span>
      </div>
      <WheelErrorBoundary
        fallback={<div className="skyline skyline--idle" aria-hidden="true" />}
      >
        <div
          ref={stage}
          className="skyline"
          role="img"
          aria-label={summary}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
        >
          <Canvas
            orthographic
            flat
            frameloop="demand"
            dpr={[1, 1.75]}
            camera={{ position: [0, 8.5, 11], zoom: 30, near: 0.1, far: 100 }}
            onCreated={(state) => {
              kick.current = () => state.invalidate();
            }}
            aria-hidden="true"
          >
            <Scene wheel={wheel} palette={palette} turn={turn} animate={animate} />
          </Canvas>
        </div>
      </WheelErrorBoundary>
      <p className="skyline__key">
        Each ball flies out from the pitch in the order it was bowled, clockwise
        around the ground: the more runs, the further it goes. The direction
        shows when it was bowled, not where it was hit.
        <span>
          <i data-k="four" />
          Four, to the rope
        </span>
        <span>
          <i data-k="six" />
          Six, over the rope
        </span>
        <span>
          <i data-k="wicket" />
          Wicket
        </span>
      </p>
    </section>
  );
}
