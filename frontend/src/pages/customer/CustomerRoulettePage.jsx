import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  Coffee,
  Coins,
  Disc3,
  Gift,
  History,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent } from "../../components/ui/dialog";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StateBox,
} from "../../components/ui/primitives";
import { fmtDate, fmtNumber } from "../../lib/utils";
import { ROULETTE_SPIN_COST, useLoyalty } from "../../services/loyaltyStore";

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function createSectorPath(cx, cy, rIn, rOut, startDeg, endDeg) {
  const p1 = polarToCartesian(cx, cy, rOut, startDeg);
  const p2 = polarToCartesian(cx, cy, rOut, endDeg);
  const p3 = polarToCartesian(cx, cy, rIn, endDeg);
  const p4 = polarToCartesian(cx, cy, rIn, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function splitLabelLines(label) {
  const words = String(label || "").trim().split(/\s+/);
  if (words.length <= 1) return [label];
  if (words.length === 2) return words;
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

function renderSectorGlyph(type, strokeColor) {
  if (type === "points") {
    return (
      <g stroke={strokeColor} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="0" cy="0" r="6.5" />
        <path d="M0 -3.2 V3.2 M-2.2 -1.2 H1.5 C2.4 -1.2 2.4 0.3 1.5 0.3 H-1.5 C-2.4 0.3 -2.4 1.8 -1.5 1.8 H2.2" />
      </g>
    );
  }
  if (type === "voucher") {
    return (
      <g stroke={strokeColor} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <rect x="-6.5" y="-2.2" width="13" height="8.5" rx="1.6" />
        <path d="M-7.5 -2.2 H7.5 M0 -2.2 V6.3 M0 -2.2 C-2.5 -5.8 -5.5 -4.2 -3.2 -2.2 M0 -2.2 C2.5 -5.8 5.5 -4.2 3.2 -2.2" />
      </g>
    );
  }
  return (
    <g stroke={strokeColor} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-4.5 -2.5 A5.5 5.5 0 1 1 -5.2 2.2" />
      <path d="M-6.2 -5.5 V-2.2 H-2.8" />
    </g>
  );
}

function playBeep(enabled, freq = 620, duration = 0.08, type = "sine") {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    osc.onended = () => ctx.close?.();
  } catch {
    // Ignore audio context blocks
  }
}

export function CustomerRoulettePage() {
  const { currentMember, roulettePrizes, rouletteLogs, spinRoulette } = useLoyalty();
  const [mustSpin, setMustSpin] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [activeTileIdx, setActiveTileIdx] = useState(null);
  const [selectedResult, setSelectedResult] = useState(null);
  const [resultModal, setResultModal] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState("");
  const spinTimerRef = useRef(null);
  const spinLockRef = useRef(false);
  const modalTimerRef = useRef(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
      if (modalTimerRef.current) clearTimeout(modalTimerRef.current);
    };
  }, []);

  const ringTiles = useMemo(() => {
    const prizes = roulettePrizes || [];
    if (prizes.length === 0) return [];
    const repeatCount = prizes.length < 8 ? 2 : 1;
    const tiles = [];
    for (let r = 0; r < repeatCount; r += 1) {
      prizes.forEach((p, prizeIdx) => {
        tiles.push({
          ...p,
          prizeIdx,
          tileKey: `${p.id}-${r}`,
        });
      });
    }
    return tiles;
  }, [roulettePrizes]);

  const memberRecentResults = useMemo(() => {
    if (!currentMember) return [];
    return (rouletteLogs || [])
      .filter((log) => log.memberId === currentMember.id)
      .slice(0, 6);
  }, [rouletteLogs, currentMember]);

  const totalWeight = useMemo(
    () => roulettePrizes.reduce((s, p) => s + Number(p.weight || 0), 0),
    [roulettePrizes]
  );

  const enoughPoints = (currentMember?.points || 0) >= ROULETTE_SPIN_COST;
  const tileCount = ringTiles.length;
  const stepDeg = tileCount > 0 ? 360 / tileCount : 30;

  const finalizeSpin = useCallback(
    (res, tileIdx) => {
      setMustSpin(false);
      if (res) {
        setActiveTileIdx(tileIdx);
        setSelectedResult(res);
        playBeep(soundEnabled, res.prize.type === "none" ? 360 : 880, 0.16, "triangle");
        // Pause briefly so user clearly sees the 3D floating hologram item before dialog opens
        if (modalTimerRef.current) clearTimeout(modalTimerRef.current);
        modalTimerRef.current = setTimeout(() => {
          setResultModal(res);
        }, 700);
      }
    },
    [soundEnabled]
  );

  const handleSpin = useCallback(async () => {
    if (mustSpin || spinLockRef.current || tileCount === 0 || !currentMember) return;
    spinLockRef.current = true; // cegah klik ganda selama menunggu server
    setError("");
    setActiveTileIdx(null);
    setSelectedResult(null);

    const res = await spinRoulette();
    spinLockRef.current = false;
    if (!res.ok) {
      setError(res.error);
      return;
    }

    playBeep(soundEnabled, 520, 0.09, "sine");

    const matchingTileIndices = ringTiles
      .map((t, idx) => (t.prizeIdx === res.winningIndex ? idx : -1))
      .filter((idx) => idx >= 0);
    const chosenTileIdx =
      matchingTileIndices[Math.floor(Math.random() * matchingTileIndices.length)] ?? 0;

    // Sector k center starts at (270 + k * stepDeg), where 270 deg = 12 o'clock.
    const targetMod = (360 - ((chosenTileIdx * stepDeg) % 360)) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const nextRotation = rotation + 360 * 5 + delta;

    setMustSpin(true);
    setRotation(nextRotation);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => {
      finalizeSpin(res, chosenTileIdx);
    }, prefersReducedMotion ? 150 : 4000);
  }, [mustSpin, tileCount, currentMember, spinRoulette, soundEnabled, ringTiles, stepDeg, rotation, finalizeSpin]);

  // Keyboard shortcut: [Spasi] activates spin when idle and no dialog is open
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code !== "Space" || resultModal) return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || tag === "button") return;
      if (!mustSpin && enoughPoints && tileCount > 0) {
        e.preventDefault();
        handleSpin();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSpin, mustSpin, enoughPoints, tileCount, resultModal]);

  if (!currentMember) return null;

  const formattedTime = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const formattedDate = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const targetReadout = mustSpin
    ? "MENGUNCI HADIAH..."
    : selectedResult?.prize?.label
      ? selectedResult.prize.label.toUpperCase()
      : "SIAP DIPUTAR";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-jakarta font-extrabold text-2xl text-espresso tracking-tight">
            Roda Keberuntungan Ilmora
          </h1>
          <p className="text-xs sm:text-sm text-mutedslate mt-0.5">
            Gunakan {ROULETTE_SPIN_COST} Poin untuk satu kali putaran dan menangkan voucher atau bonus poin.
          </p>
        </div>
        <div className="rounded-full bg-cream border border-cream-dark/25 px-4 py-2 inline-flex items-center gap-2 self-start">
          <Coins className="w-4 h-4 text-espresso" aria-hidden="true" />
          <span className="font-jakarta font-extrabold text-sm text-espresso tabular-nums">
            Saldo: {fmtNumber(currentMember.points)} Poin
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Hologram Tactical Roulette Stage */}
        <Card className="lg:col-span-7 relative z-0 overflow-hidden border-primary/25 bg-[#061820] text-white shadow-xl">
          <div
            className="relative z-0 p-4 sm:p-6"
            style={{
              backgroundImage:
                "linear-gradient(rgba(92, 170, 196, 0.09) 1px, transparent 1px), linear-gradient(90deg, rgba(92, 170, 196, 0.09) 1px, transparent 1px)",
              backgroundSize: "26px 26px",
            }}
          >
            {/* Top Bar: Shifted-Center Hologram Clock + Right Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 mb-4">
              {/* Shifted-Center Hologram Clock Box */}
              <div className="sm:col-start-3 sm:col-span-7 flex flex-col items-center">
                <div
                  className="relative w-full max-w-[295px] rounded-2xl border border-[#5CAAC4]/60 bg-[#0A2934]/60 px-4 py-2.5 backdrop-blur-md shadow-[0_0_28px_rgba(92,170,196,0.28),inset_0_0_18px_rgba(92,170,196,0.16)] overflow-hidden"
                  style={{ transform: "perspective(700px) rotateX(4deg)" }}
                >
                  {/* Hologram corner brackets */}
                  <span className="pointer-events-none absolute top-1.5 left-1.5 h-2.5 w-2.5 border-t-2 border-l-2 border-[#E8D2B5]" aria-hidden="true" />
                  <span className="pointer-events-none absolute top-1.5 right-1.5 h-2.5 w-2.5 border-t-2 border-r-2 border-[#E8D2B5]" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b-2 border-l-2 border-[#E8D2B5]" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 border-b-2 border-r-2 border-[#E8D2B5]" aria-hidden="true" />

                  {/* Animated Hologram Scan Sweep */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-[#5CAAC4]/25 to-transparent animate-holo-scan"
                  />

                  <div className="relative flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[10px] font-jakarta font-bold uppercase tracking-widest text-[#5CAAC4]">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>Jam Ilmora</span>
                      </div>
                      <p className="mt-0.5 font-jakarta font-extrabold text-xl sm:text-2xl tracking-wider tabular-nums text-[#E8D2B5] drop-shadow-[0_0_10px_rgba(92,170,196,0.65)]">
                        {formattedTime}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#5CAAC4]/50 bg-[#286B80]/45 px-2 py-0.5 text-[10px] font-bold text-[#E8D2B5]">
                        <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                        WIB
                      </span>
                      <p className="mt-1 text-[10px] font-medium text-white/85 whitespace-nowrap">
                        {formattedDate}
                      </p>
                    </div>
                  </div>
                </div>
                {/* Hologram Projection Cone below clock */}
                <div
                  aria-hidden="true"
                  className="h-3 w-40 bg-gradient-to-b from-[#5CAAC4]/35 to-transparent blur-[5px]"
                />
              </div>

              {/* Right Corner Balance & Audio Toggle */}
              <div className="sm:col-span-3 flex items-center justify-center sm:justify-end gap-2">
                <div className="rounded-xl border border-[#5CAAC4]/45 bg-[#0A2530]/75 backdrop-blur-sm px-3 py-2 text-right">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-[#5CAAC4]">
                    Biaya Spin
                  </span>
                  <span className="font-jakarta font-extrabold text-xs text-[#E8D2B5] tabular-nums">
                    {ROULETTE_SPIN_COST} Poin
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  aria-label={soundEnabled ? "Matikan efek suara roulette" : "Aktifkan efek suara roulette"}
                  title={soundEnabled ? "Suara aktif" : "Suara nonaktif"}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#5CAAC4]/50 bg-[#0A2530]/80 text-[#E8D2B5] backdrop-blur-sm transition hover:bg-[#286B80]/55 focus-visible:outline-2 focus-visible:outline-[#E8D2B5]"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-white/60" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Hologram Wheel + 3D Floating Selected Item Projection */}
            {tileCount === 0 ? (
              <div className="rounded-2xl bg-white p-4 text-espresso">
                <StateBox
                  state="empty"
                  title="Segmen roulette belum tersedia"
                  description="Admin belum mengonfigurasi hadiah roulette."
                />
              </div>
            ) : (
              <div className="relative mx-auto my-2 flex flex-col items-center justify-center pt-3 pb-4">
                {/* Ambient Hologram Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 mx-auto my-auto h-[330px] w-[330px] sm:h-[405px] sm:w-[405px] rounded-full blur-2xl opacity-55"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(92,170,196,0.5) 0%, rgba(40,107,128,0.28) 52%, transparent 75%)",
                  }}
                />

                {/* 3D Floating Hologram Projection of the Selected / Won Item */}
                {selectedResult && !mustSpin && (
                  <div className="relative z-20 mb-2 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => setResultModal(selectedResult)}
                      className="animate-holo-float group relative rounded-2xl border border-[#E8D2B5]/85 bg-[#08242E]/85 px-4 py-2.5 text-left backdrop-blur-md shadow-[0_14px_34px_rgba(92,170,196,0.45),0_0_20px_rgba(232,210,181,0.3)] focus-visible:outline-2 focus-visible:outline-[#E8D2B5]"
                    >
                      <span className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-tr from-[#5CAAC4]/20 via-transparent to-[#E8D2B5]/20" aria-hidden="true" />
                      <div className="relative flex items-center gap-3">
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8D2B5]/70 shadow-md"
                          style={{
                            backgroundColor: selectedResult.prize.colorHex || "#286B80",
                            color: selectedResult.prize.textColor || "#FFFFFF",
                          }}
                        >
                          {selectedResult.prize.type === "points" ? (
                            <Coins className="w-4 h-4" aria-hidden="true" />
                          ) : selectedResult.prize.type === "voucher" ? (
                            <Coffee className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          )}
                        </span>
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5CAAC4]">
                            Item Terpilih • Hologram 3D
                          </span>
                          <span className="font-jakarta font-extrabold text-sm text-[#E8D2B5]">
                            {selectedResult.prize.label}
                          </span>
                        </div>
                      </div>
                    </button>
                    {/* Hologram Emitter Light Cone connecting item down to pointer */}
                    <div
                      aria-hidden="true"
                      className="h-4 w-24 bg-gradient-to-b from-[#5CAAC4]/45 to-transparent blur-[4px]"
                    />
                  </div>
                )}

                {/* Top 12-o'clock Hologram Pointer */}
                <div
                  aria-hidden="true"
                  className="relative z-10 -mb-3 flex flex-col items-center drop-shadow-[0_4px_14px_rgba(92,170,196,0.75)]"
                >
                  <div className="h-2.5 w-6 rounded-t-md border border-[#E8D2B5]/90 bg-[#2C1810]" />
                  <div className="w-0 h-0 border-l-[12px] border-r-[12px] border-t-[16px] border-l-transparent border-r-transparent border-t-[#E8D2B5]" />
                </div>

                {/* Wheel + Center Squircle IL Hub */}
                <div
                  className="relative h-[310px] w-[310px] sm:h-[388px] sm:w-[388px] flex items-center justify-center"
                  style={{
                    transform: "perspective(1100px) rotateX(8deg)",
                  }}
                >
                  {/* Outer Stationary Dashed Hologram Telemetry Ring */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full border border-dashed border-[#5CAAC4]/50 shadow-[0_0_24px_rgba(92,170,196,0.25)]"
                  />

                  {/* Spinning SVG Wheel */}
                  <div
                    className="h-full w-full p-2"
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      transition: mustSpin
                        ? "transform 3.9s cubic-bezier(0.12, 0.85, 0.16, 1)"
                        : "none",
                      willChange: "transform",
                    }}
                  >
                    <svg viewBox="0 0 420 420" className="w-full h-full overflow-visible" aria-hidden="true">
                      <defs>
                        <radialGradient id="ilmoraWheelSheen" cx="50%" cy="50%" r="52%">
                          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.2" />
                          <stop offset="65%" stopColor="#5CAAC4" stopOpacity="0.08" />
                          <stop offset="100%" stopColor="#071A21" stopOpacity="0.28" />
                        </radialGradient>
                        <filter id="ilmoraHoloGlow" x="-20%" y="-20%" width="140%" height="140%">
                          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#5CAAC4" floodOpacity="0.65" />
                        </filter>
                      </defs>

                      {/* Outer Bezel Circle */}
                      <circle
                        cx="210"
                        cy="210"
                        r="202"
                        fill="#082029"
                        fillOpacity="0.88"
                        stroke="#5CAAC4"
                        strokeOpacity="0.75"
                        strokeWidth="3"
                      />

                      {ringTiles.map((tile, idx) => {
                        const centerAngle = 270 + idx * stepDeg;
                        const halfSpan = stepDeg / 2;
                        const isWinner = !mustSpin && activeTileIdx === idx;
                        const path = createSectorPath(
                          210,
                          210,
                          54,
                          isWinner ? 201 : 196,
                          centerAngle - halfSpan,
                          centerAngle + halfSpan
                        );
                        const lines = splitLabelLines(tile.label);
                        const textColor = tile.textColor || "#FFFFFF";
                        return (
                          <g
                            key={tile.tileKey}
                            filter={isWinner ? "url(#ilmoraHoloGlow)" : undefined}
                          >
                            <path
                              d={path}
                              fill={tile.colorHex || "#286B80"}
                              fillOpacity={isWinner ? 0.98 : 0.84}
                              stroke={isWinner ? "#E8D2B5" : "#5CAAC4"}
                              strokeOpacity={isWinner ? 1 : 0.55}
                              strokeWidth={isWinner ? "2.6" : "1.25"}
                            />
                            <path d={path} fill="url(#ilmoraWheelSheen)" />

                            {/* Radial Content Aligned Upright at 12 o'clock */}
                            <g transform={`rotate(${idx * stepDeg} 210 210)`}>
                              <g transform="translate(210, 56)">
                                <circle
                                  cx="0"
                                  cy="0"
                                  r="14"
                                  fill="#071A21"
                                  fillOpacity="0.38"
                                  stroke={isWinner ? "#E8D2B5" : textColor}
                                  strokeOpacity={isWinner ? 0.95 : 0.6}
                                  strokeWidth="1.3"
                                />
                                {renderSectorGlyph(tile.type, textColor)}
                              </g>

                              <text
                                x="210"
                                y={lines.length > 1 ? "94" : "101"}
                                textAnchor="middle"
                                fill={textColor}
                                fontFamily="Plus Jakarta Sans, sans-serif"
                                fontWeight="800"
                                fontSize="11.5"
                              >
                                {lines.map((line, lineIdx) => (
                                  <tspan key={lineIdx} x="210" dy={lineIdx === 0 ? "0" : "13"}>
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                            </g>
                          </g>
                        );
                      })}

                      {/* Concentric Inner Telemetry Ring */}
                      <circle
                        cx="210"
                        cy="210"
                        r="189"
                        fill="none"
                        stroke="#E8D2B5"
                        strokeOpacity="0.4"
                        strokeWidth="1"
                        strokeDasharray="3 5"
                      />
                    </svg>
                  </div>

                  {/* Center Squircle Hub with Custom Geometric IL Monogram */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
                  >
                    <div className="relative flex h-[86px] w-[86px] sm:h-[98px] sm:w-[98px] items-center justify-center rounded-[22px] bg-gradient-to-br from-[#2C1810] via-[#1B100B] to-[#0A2530] p-1.5 shadow-[0_0_28px_rgba(92,170,196,0.55)] ring-2 ring-[#5CAAC4]/80">
                      <span className="absolute top-2 left-2 h-1.5 w-1.5 rounded-full bg-[#E8D2B5]/75" />
                      <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-[#E8D2B5]/75" />
                      <span className="absolute bottom-2 left-2 h-1.5 w-1.5 rounded-full bg-[#E8D2B5]/75" />
                      <span className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-[#E8D2B5]/75" />

                      <div className="relative flex h-full w-full items-center justify-center rounded-[16px] border-2 border-[#E8D2B5]/90 bg-[#081C24] shadow-[inset_0_0_16px_rgba(92,170,196,0.5)]">
                        <span className="absolute top-0 left-1/2 -translate-x-1/2 h-2.5 w-[2px] bg-[#5CAAC4]" />
                        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-2.5 w-[2px] bg-[#5CAAC4]" />

                        <svg
                          viewBox="0 0 80 64"
                          className="h-11 w-14 drop-shadow-[0_0_8px_rgba(232,210,181,0.6)]"
                        >
                          <defs>
                            <linearGradient id="ilmoraHubGrad" x1="0" y1="0" x2="1" y2="1">
                              <stop offset="0%" stopColor="#E8D2B5" />
                              <stop offset="100%" stopColor="#5CAAC4" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M15 11 H33 V19 H28.5 V45 H33 V53 H15 V45 H19.5 V19 H15 Z"
                            fill="url(#ilmoraHubGrad)"
                            stroke="#081C24"
                            strokeWidth="1"
                          />
                          <path
                            d="M41 11 H50.5 V44 H65 V53 H41 Z"
                            fill="url(#ilmoraHubGrad)"
                            stroke="#081C24"
                            strokeWidth="1"
                          />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Control Row: Target Status Pill + Glowing Spin Button */}
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <div className="w-full sm:w-auto rounded-xl border border-[#5CAAC4]/45 bg-[#0A2530]/75 backdrop-blur-sm px-4 py-2.5 text-center sm:text-left">
                <span className="text-[11px] font-bold tracking-wider text-[#5CAAC4] mr-2">
                  TARGET:
                </span>
                <span className="font-jakarta font-extrabold text-xs sm:text-sm tracking-wide text-[#E8D2B5]">
                  {targetReadout}
                </span>
              </div>

              <button
                type="button"
                disabled={mustSpin || !enoughPoints || tileCount === 0}
                onClick={handleSpin}
                className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#E8D2B5]/75 bg-gradient-to-r from-[#286B80] to-[#005367] px-6 py-2.5 font-jakarta text-xs sm:text-sm font-extrabold uppercase tracking-wide text-white shadow-[0_0_24px_rgba(92,170,196,0.45)] transition hover:from-[#005367] hover:to-[#286B80] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Disc3 className={`w-4 h-4 ${mustSpin ? "animate-spin" : ""}`} aria-hidden="true" />
                <span>
                  {mustSpin
                    ? "Memutar Roda..."
                    : `Putar Roda (${ROULETTE_SPIN_COST} Poin) [Spasi]`}
                </span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 w-full rounded-xl bg-danger-soft border border-danger/30 px-3.5 py-2.5 text-xs text-danger-foreground flex items-start gap-2"
              >
                <TriangleAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {!enoughPoints && !mustSpin && (
              <div
                role="status"
                className="mt-4 w-full rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900"
              >
                Saldo poin Anda ({fmtNumber(currentMember.points)} Poin) belum mencukupi. Dibutuhkan minimal {ROULETTE_SPIN_COST} Poin untuk memutar roda.
              </div>
            )}

            {/* Recent Spin Chips */}
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border border-[#5CAAC4]/30 bg-[#041116]/70 backdrop-blur-sm px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E8D2B5]">
                <History className="w-4 h-4 shrink-0 text-[#5CAAC4]" aria-hidden="true" />
                <span>Putaran Terakhir (Maks. 6):</span>
              </div>
              {memberRecentResults.length === 0 ? (
                <span className="text-xs text-white/75">Belum ada riwayat putaran.</span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {memberRecentResults.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-jakarta font-bold shadow-sm border border-white/25"
                      style={{
                        backgroundColor: item.colorHex || "#286B80",
                        color: item.textColor || "#FFFFFF",
                      }}
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Right Sector & Odds List */}
        <Card className="lg:col-span-5 border-primary/20">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2 text-base">
              <span className="inline-flex items-center gap-2">
                <Gift className="w-4 h-4 text-primary" aria-hidden="true" />
                Daftar Hadiah &amp; Peluang
              </span>
              <Badge variant="outline" className="tabular-nums">
                {roulettePrizes.length} Sektor
              </Badge>
            </CardTitle>
            <CardDescription>
              Hadiah voucher otomatis masuk ke Dompet Voucher dan hasil ditentukan oleh server.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {roulettePrizes.map((p) => {
              const pct = totalWeight > 0 ? Math.round((Number(p.weight) / totalWeight) * 100) : 0;
              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-primary/15 bg-canvas px-3.5 py-3 flex items-center justify-between gap-3 transition hover:border-primary/35"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-espresso/15 shadow-sm"
                      style={{
                        backgroundColor: p.colorHex || "#286B80",
                        color: p.textColor || "#FFFFFF",
                      }}
                      aria-hidden="true"
                    >
                      {p.type === "points" ? (
                        <Coins className="w-4 h-4" />
                      ) : p.type === "voucher" ? (
                        <Coffee className="w-4 h-4" />
                      ) : (
                        <RotateCcw className="w-4 h-4" />
                      )}
                    </span>
                    <div>
                      <p className="font-jakarta font-bold text-sm text-espresso">{p.label}</p>
                      <p className="text-[11px] text-mutedslate">
                        {p.type === "points"
                          ? `Bonus saldo • Bobot ${p.weight}x`
                          : p.type === "voucher"
                            ? `Voucher kasir • Bobot ${p.weight}x`
                            : `Non-hadiah • Bobot ${p.weight}x`}
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline" className="tabular-nums font-bold">
                    {pct}%
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Dialog Hasil Putaran */}
      <Dialog open={Boolean(resultModal)} onOpenChange={(open) => !open && setResultModal(null)}>
        <DialogContent
          title={resultModal?.prize?.type === "none" ? "Belum Beruntung" : "Selamat! Anda Mendapat Hadiah"}
          description={resultModal?.prize?.label}
          className="max-w-sm"
        >
          {resultModal && (
            <div className="space-y-4 text-center">
              <div className="rounded-2xl bg-primary-soft/80 border border-primary/20 p-4">
                <p className="font-jakarta font-extrabold text-xl text-espresso">{resultModal.prize.label}</p>
                {resultModal.prize.type === "points" && (
                  <p className="text-xs text-primary-dark mt-1">Poin bonus langsung ditambahkan ke saldo Anda.</p>
                )}
                {resultModal.prize.type === "none" && (
                  <p className="text-xs text-mutedslate mt-1">Coba putar lagi saat poin Anda terkumpul kembali.</p>
                )}
              </div>

              {resultModal.voucher && (
                <div className="rounded-2xl border border-primary/20 bg-white p-4 flex flex-col items-center gap-2">
                  <QRCodeSVG value={resultModal.voucher.qrPayload} size={136} />
                  <p className="font-jakarta font-bold text-xs text-espresso mt-1">
                    Kode: <span className="tabular-nums">{resultModal.voucher.code}</span>
                  </p>
                  <p className="text-[11px] text-mutedslate">
                    Berlaku hingga {fmtDate(resultModal.voucher.expiresAt)}. Tersimpan di halaman Reward.
                  </p>
                </div>
              )}

              <Button className="w-full" onClick={() => setResultModal(null)}>
                Tutup
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
