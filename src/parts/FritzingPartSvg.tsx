import React, { useMemo } from 'react';
import { PartDefinition, SimulationState } from '../types/circuit';
import { sanitizeSvgMarkup } from '../engine/security';

const SafeCustomSvg: React.FC<{ svg: string; alt: string }> = ({ svg, alt }) => {
  const dataUrl = useMemo(() => {
    const clean = sanitizeSvgMarkup(svg);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
  }, [svg]);

  return (
    <img
      src={dataUrl}
      alt={alt}
      draggable={false}
      className="w-full h-full object-contain pointer-events-none select-none"
    />
  );
};

interface FritzingPartSvgProps {
  partId: string;
  def: PartDefinition;
  sim: SimulationState;
  resistanceOhms?: number;
}

const RESISTOR_DIGIT_COLORS = [
  '#111827', // 0 Black
  '#92400E', // 1 Brown
  '#DC2626', // 2 Red
  '#EA580C', // 3 Orange
  '#EAB308', // 4 Yellow
  '#16A34A', // 5 Green
  '#2563EB', // 6 Blue
  '#7C3AED', // 7 Violet
  '#6B7280', // 8 Grey
  '#F8FAFC', // 9 White
];

export function getResistor4BandColors(ohmsInput: number): [string, string, string, string] {
  const ohms = Math.max(1, Math.round(ohmsInput));
  const digits = String(ohms);
  if (digits.length === 1) {
    // e.g. 5Ω -> 5, 0, x0.1 (Gold)
    return [
      RESISTOR_DIGIT_COLORS[Number(digits[0])],
      RESISTOR_DIGIT_COLORS[0],
      '#D4AF37',
      '#D4AF37',
    ];
  }
  const d1 = Number(digits[0]);
  const d2 = Number(digits[1]);
  const mult = Math.min(9, Math.max(0, digits.length - 2));
  return [
    RESISTOR_DIGIT_COLORS[d1] || '#92400E',
    RESISTOR_DIGIT_COLORS[d2] || '#111827',
    RESISTOR_DIGIT_COLORS[mult] || '#92400E',
    '#D4AF37', // ±5% Gold
  ];
}

const LED_FILTER: Record<string, { filter: string; glow: string }> = {
  'led-red': { filter: 'none', glow: '#EF4444' },
  'led-yellow': { filter: 'hue-rotate(50deg) saturate(1.4) brightness(1.2)', glow: '#FACC15' },
  'led-green': { filter: 'hue-rotate(115deg) saturate(1.3)', glow: '#22C55E' },
  'led-blue': { filter: 'hue-rotate(215deg) saturate(1.4)', glow: '#3B82F6' },
  'led-white': { filter: 'saturate(0) brightness(1.45)', glow: '#F8FAFC' },
};

/**
 * Renders genuine official Fritzing Breadboard SVGs (/public/fritzing/*.svg)
 * with live simulation overlays (LED glow, water droplets, moisture %, status badges).
 */
export const FritzingPartSvg: React.FC<FritzingPartSvgProps> = ({
  partId,
  def,
  sim,
  resistanceOhms,
}) => {
  if (def.customSvg) {
    return <SafeCustomSvg svg={def.customSvg} alt={def.name} />;
  }

  switch (def.type) {
    case 'arduino-uno':
      return (
        <div className="relative w-full h-full pointer-events-none select-none overflow-visible">
          {/* Arduino USB Type-B Power Cable (plugs in smoothly when simulation runs) */}
          <svg
            viewBox="0 0 110 64"
            className="absolute pointer-events-none transition-all duration-300"
            style={{
              left: sim.isRunning ? -92 : -118,
              top: 25,
              width: 110,
              height: 64,
              opacity: sim.isRunning ? 1 : 0.45,
            }}
          >
            {/* Blue Arduino USB Cable Cord */}
            <path
              d="M 0 32 C 18 32, 22 32, 42 32"
              fill="none"
              stroke={sim.isRunning ? '#0284C7' : '#64748B'}
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M 0 30 C 18 30, 22 30, 42 30"
              fill="none"
              stroke={sim.isRunning ? '#38BDF8' : '#94A3B8'}
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.7"
            />
            {/* Strain Relief Boots */}
            <rect x="38" y="24" width="12" height="16" rx="2" fill="#1E293B" />
            {/* USB-B Plug Housing */}
            <rect x="48" y="16" width="44" height="32" rx="4" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
            <text x="70" y="35" fill={sim.isRunning ? '#38BDF8' : '#94A3B8'} fontSize="8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              USB
            </text>
            {/* Metal USB-B Connector Tip */}
            <rect x="92" y="21" width="16" height="22" rx="1.5" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.2" />
            {sim.isRunning && (
              <circle cx="56" cy="22" r="3" fill="#22C55E" />
            )}
          </svg>
          {sim.isRunning && (
            <div
              className="absolute -left-20 top-1.5 px-1.5 py-0.5 rounded bg-emerald-500/95 text-slate-950 text-[9px] font-bold shadow whitespace-nowrap"
            >
              🔌 USB 5V 전원 ON
            </div>
          )}

          <img
            src="/fritzing/arduino-uno.svg"
            alt="Arduino Uno R3"
            draggable={false}
            className="w-full h-full object-fill drop-shadow-md"
          />
          {/* Live Power ON LED overlay */}
          {sim.isRunning && (
            <div
              className="absolute w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_3px_#22c55e] animate-pulse"
              style={{ left: '84%', top: '34%' }}
            />
          )}
          {/* Live Pin 13 L-LED overlay */}
          {sim.digitalOutputs['D13'] && (
            <div
              className="absolute w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_3px_#f59e0b]"
              style={{ left: '38%', top: '26%' }}
            />
          )}
        </div>
      );

    case 'breadboard-half':
      return (
        <div className="relative w-full h-full pointer-events-none select-none">
          <img
            src="/fritzing/breadboard-400.svg"
            alt="400-Hole Breadboard"
            draggable={false}
            className="w-full h-full object-fill pointer-events-none select-none drop-shadow-md"
          />
          {/* Clear + (Red) and - (Blue) power rail markings matching catalog.ts pin rails */}
          <svg
            viewBox="0 0 245.037 151.2"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* Top - (Blue, cy=7.2) */}
            <line x1="20" y1="2.8" x2="225" y2="2.8" stroke="#2563EB" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
            <text x="11" y="9.2" fill="#2563EB" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">−</text>
            <text x="230" y="9.2" fill="#2563EB" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">−</text>

            {/* Top + (Red, cy=14.4) */}
            <line x1="20" y1="18.6" x2="225" y2="18.6" stroke="#DC2626" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
            <text x="11" y="16.8" fill="#DC2626" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">+</text>
            <text x="230" y="16.8" fill="#DC2626" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">+</text>

            {/* Bottom - (Blue, cy=136.8) */}
            <line x1="20" y1="132.4" x2="225" y2="132.4" stroke="#2563EB" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
            <text x="11" y="139" fill="#2563EB" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">−</text>
            <text x="230" y="139" fill="#2563EB" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">−</text>

            {/* Bottom + (Red, cy=144.0) */}
            <line x1="20" y1="148.4" x2="225" y2="148.4" stroke="#DC2626" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" />
            <text x="11" y="146.5" fill="#DC2626" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">+</text>
            <text x="230" y="146.5" fill="#DC2626" fontSize="6.5" fontWeight="bold" fontFamily="sans-serif">+</text>
          </svg>
        </div>
      );

    case 'soil-moisture':
      return (
        <div className="relative w-full h-full pointer-events-none select-none overflow-visible">
          {/* Connecting black & white 2-wire lead from Blue LM393 module top to YL-69 Fork Probe */}
          <svg
            viewBox="0 0 130 60"
            className="absolute pointer-events-none overflow-visible"
            style={{ left: 10, top: -32, width: 130, height: 60 }}
          >
            <path
              d="M 12 38 C 12 4, 88 2, 92 38"
              fill="none"
              stroke="#1E293B"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M 22 38 C 22 10, 100 8, 102 38"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M 22 38 C 22 10, 100 8, 102 38"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="0.8"
              strokeLinecap="round"
            />
          </svg>

          {/* YL-69 2-Prong Fork Probe mounted alongside the Blue LM393 Module */}
          <div
            className="absolute pointer-events-none"
            style={{ left: 74, top: 2, width: 58, height: 158 }}
          >
            <img
              src="/fritzing/fc28-probe.svg"
              alt="YL-69 Soil Probe"
              draggable={false}
              className="w-full h-full object-contain drop-shadow-md"
            />
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-slate-900/90 border border-sky-400/60 text-sky-300 text-[9.5px] font-mono font-bold whitespace-nowrap">
              💧 {sim.soilMoisturePercent}%
            </div>
          </div>

          {/* Blue FC-28 / LM393 4-pin Comparator Module */}
          <img
            src="/fritzing/fc28-module.svg"
            alt="FC-28 LM393 Module"
            draggable={false}
            className="w-full h-full object-fill drop-shadow-md"
          />
          {/* Live PWR & DO LEDs on LM393 module */}
          {sim.isRunning && (
            <div
              className="absolute w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_2px_#ef4444]"
              style={{ left: '72%', top: '70%' }}
            />
          )}
          {sim.isRunning && sim.soilMoisturePercent < 40 && (
            <div
              className="absolute w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_2px_#22c55e]"
              style={{ left: '16%', top: '70%' }}
            />
          )}
        </div>
      );

    case 'l9110s-driver':
      return (
        <div className="relative w-full h-full pointer-events-none select-none">
          <img
            src="/fritzing/l9110s-driver.svg"
            alt="L9110S Motor Driver"
            draggable={false}
            className="w-full h-full object-fill drop-shadow-md"
          />
          {sim.pumpRunning && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-emerald-500/95 text-slate-950 text-[9px] font-mono font-extrabold shadow-lg animate-pulse whitespace-nowrap">
              MOTOR ON
            </div>
          )}
        </div>
      );

    case 'water-pump':
      return (
        <div className="relative w-full h-full pointer-events-none select-none">
          <img
            src="/fritzing/water-pump.svg"
            alt="Mini Water Pump"
            draggable={false}
            className="w-full h-full object-fill drop-shadow-md"
          />
          {sim.pumpRunning && (
            <>
              <div className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full bg-sky-500 text-white text-[10px] font-bold shadow-lg animate-bounce whitespace-nowrap">
                💧 물 공급 중!
              </div>
              <div className="absolute inset-0 rounded-xl ring-2 ring-sky-400/70 animate-pulse" />
            </>
          )}
        </div>
      );

    case 'buzzer':
      return (
        <div className="relative w-full h-full pointer-events-none select-none">
          {sim.buzzerOn && (
            <div className="absolute -inset-2 rounded-full border-2 border-amber-400 bg-amber-400/20 animate-ping" />
          )}
          <img
            src="/fritzing/buzzer.svg"
            alt="Active Piezo Buzzer"
            draggable={false}
            className="w-full h-full object-fill drop-shadow-md"
          />
          {sim.buzzerOn && (
            <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-bold whitespace-nowrap">
              🔊 삐-!
            </div>
          )}
        </div>
      );

    case 'battery-9v':
      return (
        <img
          src="/fritzing/battery-9v.svg"
          alt="9V Battery"
          draggable={false}
          className="w-full h-full object-fill pointer-events-none select-none drop-shadow-md"
        />
      );

    case 'resistor-220': {
      const ohms = resistanceOhms ?? 220;
      const [b1, b2, b3, b4] = getResistor4BandColors(ohms);
      return (
        <svg
          viewBox="0 0 100 30"
          className="w-full h-full pointer-events-none select-none drop-shadow-sm"
          preserveAspectRatio="none"
        >
          {/* Metal Leads */}
          <line x1="0" y1="15" x2="22" y2="15" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="78" y1="15" x2="100" y2="15" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
          {/* Ceramic Body */}
          <rect x="20" y="5" width="60" height="20" rx="6" fill="#E6C79C" stroke="#B08D57" strokeWidth="1.2" />
          {/* Top Gloss Highlight */}
          <rect x="23" y="7" width="54" height="4" rx="2" fill="#FFFFFF" opacity="0.35" />
          {/* 4-Band Color Code */}
          <rect x="29" y="5.5" width="5.5" height="19" fill={b1} />
          <rect x="39.5" y="5.5" width="5.5" height="19" fill={b2} />
          <rect x="50" y="5.5" width="5.5" height="19" fill={b3} />
          <rect x="65" y="5.5" width="5" height="19" fill={b4} />
        </svg>
      );
    }

    case 'led-red':
    case 'led-yellow':
    case 'led-green':
    case 'led-blue':
    case 'led-white': {
      const style = LED_FILTER[def.type] || LED_FILTER['led-red'];
      const isLit = Boolean(sim.ledStates[partId]);
      const brightness = sim.ledBrightness?.[partId] ?? 1;
      const overcurrent = Boolean(sim.ledOvercurrent?.[partId]);
      return (
        <div className="relative w-full h-full pointer-events-none select-none">
          {isLit && (
            <div
              className="absolute rounded-full blur-md"
              style={{
                left: '10%',
                top: '2%',
                width: '80%',
                height: '45%',
                backgroundColor: style.glow,
                opacity: Math.max(0.18, Math.min(0.9, 0.85 * brightness)),
              }}
            />
          )}
          {isLit && overcurrent && (
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap px-1 py-0.5 rounded bg-amber-500 text-[8px] font-bold text-white shadow">
              ⚡저항주의
            </div>
          )}
          <img
            src="/fritzing/led-5mm.svg"
            alt={def.name}
            draggable={false}
            style={{
              filter: isLit
                ? `${style.filter === 'none' ? '' : style.filter} brightness(${(0.8 + 0.6 * brightness).toFixed(2)})`
                : `${style.filter === 'none' ? '' : style.filter} brightness(0.75)`,
            }}
            className="w-full h-full object-fill drop-shadow-md"
          />
        </div>
      );
    }

    case 'relay-1ch':
      return (
        <svg viewBox="0 0 136 110" className="w-full h-full pointer-events-none select-none drop-shadow-md">
          <rect x="8" y="8" width="120" height="94" rx="5" fill="#1E3A8A" stroke="#172554" strokeWidth="2" />
          <rect x="36" y="20" width="54" height="68" rx="3" fill="#0284C7" stroke="#0369A1" strokeWidth="1.5" />
          <text x="63" y="44" fill="#E0F2FE" fontSize="7" fontWeight="bold" textAnchor="middle">SRD-05VDC</text>
          <rect x="44" y="64" width="38" height="16" rx="3" fill="#0F172A" />
          <text
            x="63"
            y="75"
            fill={sim.relayActive ? '#4ADE80' : '#94A3B8'}
            fontSize="8"
            fontFamily="monospace"
            fontWeight="bold"
            textAnchor="middle"
          >
            {sim.relayActive ? 'ON ●' : 'OFF'}
          </text>
          <rect x="104" y="18" width="24" height="74" rx="2" fill="#16A34A" stroke="#15803D" strokeWidth="1.5" />
        </svg>
      );

    case 'i2c-lcd':
      return (
        <svg viewBox="0 0 210 102" className="w-full h-full pointer-events-none select-none drop-shadow-md">
          <rect x="16" y="4" width="190" height="94" rx="4" fill="#15803D" stroke="#14532D" strokeWidth="2" />
          <rect x="26" y="14" width="170" height="74" rx="3" fill="#1E293B" />
          <rect
            x="34"
            y="22"
            width="154"
            height="58"
            rx="2"
            fill={sim.isRunning ? '#84CC16' : '#365314'}
            stroke="#1A2E05"
            strokeWidth="1.5"
          />
          <text x="40" y="44" fill="#1A2E05" fontSize="11" fontFamily="monospace" fontWeight="bold">
            {(sim.lcdLines[0] || '').slice(0, 16)}
          </text>
          <text x="40" y="66" fill="#1A2E05" fontSize="11" fontFamily="monospace" fontWeight="bold">
            {(sim.lcdLines[1] || '').slice(0, 16)}
          </text>
        </svg>
      );

    case 'dht11':
      return (
        <svg viewBox="0 0 78 98" className="w-full h-full pointer-events-none select-none drop-shadow-md">
          <rect x="14" y="8" width="50" height="62" rx="4" fill="#0284C7" stroke="#0369A1" strokeWidth="2" />
          <text x="39" y="66" fill="#E0F2FE" fontSize="7" fontFamily="monospace" textAnchor="middle">
            {sim.temperatureC}°C {sim.airHumidityPercent}%
          </text>
          <line x1="22" y1="70" x2="22" y2="88" stroke="#94A3B8" strokeWidth="3" />
          <line x1="39" y1="70" x2="39" y2="88" stroke="#94A3B8" strokeWidth="3" />
          <line x1="56" y1="70" x2="56" y2="88" stroke="#94A3B8" strokeWidth="3" />
        </svg>
      );

    default:
      return (
        <svg viewBox={`0 0 ${def.width} ${def.height}`} className="w-full h-full pointer-events-none">
          <rect
            x="2"
            y="2"
            width={def.width - 4}
            height={def.height - 4}
            rx="6"
            fill="#334155"
            stroke="#64748B"
            strokeWidth="2"
          />
          <text x={def.width / 2} y={def.height / 2} fill="#F8FAFC" fontSize="11" textAnchor="middle">
            {def.name}
          </text>
        </svg>
      );
  }
};
