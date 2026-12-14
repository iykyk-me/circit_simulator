import React, { useEffect, useState } from 'react';
import {
  X,
  Usb,
  Zap,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Droplets,
  RefreshCw,
} from 'lucide-react';
import { BridgeStatus, PicoSerialBridge } from '../engine/webSerialBridge';

interface HardwareBridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  bridge: PicoSerialBridge;
  status: BridgeStatus;
  statusMessage: string;
  syncWithWebCode: boolean;
  onToggleSyncWithWebCode: (enabled: boolean) => void;
}

const PICO_BRIDGE_INO_SOURCE = `/*
 * 피코 클래스 (Physical Coding Class) - PiCo Bridge v1.0
 * Board: Arduino Uno (ATmega328P), Baud: 115200
 */
String rxLine = "";
void setup() {
  Serial.begin(115200);
  rxLine.reserve(64);
  Serial.println("PICO_BRIDGE_READY");
}
void handleCommand(String cmd) {
  cmd.trim();
  if (cmd.length() == 0) return;
  if (cmd == "PING") { Serial.println("PONG"); return; }
  char op = cmd.charAt(0);
  int sp1 = cmd.indexOf(' ');
  if (sp1 < 0) return;
  String rest = cmd.substring(sp1 + 1);
  int sp2 = rest.indexOf(' ');
  if (op == 'R') {
    int idx = rest.toInt();
    if (idx >= 0 && idx <= 5) {
      Serial.print("A"); Serial.print(idx); Serial.print(":"); Serial.println(analogRead(A0 + idx));
    }
    return;
  }
  if (op == 'D') {
    int pin = rest.toInt();
    if (pin >= 2 && pin <= 13) {
      Serial.print("D"); Serial.print(pin); Serial.print(":"); Serial.println(digitalRead(pin));
    }
    return;
  }
  if (sp2 < 0) return;
  int pin = rest.substring(0, sp2).toInt();
  String arg = rest.substring(sp2 + 1); arg.trim();
  if (pin < 2 || pin > 13) return;
  if (op == 'M') {
    char m = arg.charAt(0);
    pinMode(pin, m == 'O' ? OUTPUT : (m == 'U' ? INPUT_PULLUP : INPUT));
    Serial.println("OK");
  } else if (op == 'W') {
    pinMode(pin, OUTPUT);
    digitalWrite(pin, arg.toInt() ? HIGH : LOW);
    Serial.println("OK");
  } else if (op == 'P') {
    pinMode(pin, OUTPUT);
    analogWrite(pin, constrain(arg.toInt(), 0, 255));
    Serial.println("OK");
  }
}
void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\\n' || c == '\\r') {
      if (rxLine.length() > 0) { handleCommand(rxLine); rxLine = ""; }
    } else if (rxLine.length() < 60) {
      rxLine += c;
    }
  }
}
`;

export const HardwareBridgeModal: React.FC<HardwareBridgeModalProps> = ({
  isOpen,
  onClose,
  bridge,
  status,
  statusMessage,
  syncWithWebCode,
  onToggleSyncWithWebCode,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flashPct, setFlashPct] = useState<number>(0);
  const [flashStage, setFlashStage] = useState<string>('');
  const [flashLogs, setFlashLogs] = useState<string[]>([]);
  const [pinStates, setPinStates] = useState<Record<number, boolean>>({});
  const [analogValues, setAnalogValues] = useState<Record<number, number | null>>({});
  const [pollingA0, setPollingA0] = useState(false);
  const [hasBuiltinHex, setHasBuiltinHex] = useState(false);

  // Check if a pre-compiled public/firmware/pico_bridge_uno.hex exists on the server
  useEffect(() => {
    if (!isOpen) return;
    fetch('/firmware/pico_bridge_uno.hex', { method: 'HEAD' })
      .then((res) => setHasBuiltinHex(res.ok))
      .catch(() => setHasBuiltinHex(false));
  }, [isOpen]);

  // Live A0 polling when enabled
  useEffect(() => {
    if (!isOpen || !pollingA0 || status !== 'connected-bridge') return;
    const timer = window.setInterval(async () => {
      const v = await bridge.analogRead(0);
      if (v !== null) setAnalogValues((prev) => ({ ...prev, 0: v }));
    }, 450);
    return () => window.clearInterval(timer);
  }, [isOpen, pollingA0, status, bridge]);

  if (!isOpen) return null;

  const supported = PicoSerialBridge.isSupported();

  const handleConnect = async () => {
    setError(null);
    setBusy(true);
    try {
      await bridge.connect();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'USB 연결에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setPollingA0(false);
    await bridge.disconnect();
    setPinStates({});
  };

  const handleDownloadIno = () => {
    const blob = new Blob([PICO_BRIDGE_INO_SOURCE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pico_bridge.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFlashHexText = async (hexText: string) => {
    setError(null);
    setBusy(true);
    setFlashPct(0);
    setFlashStage('업로드 준비 중...');
    setFlashLogs([]);
    try {
      await bridge.flashBridgeHex(
        hexText,
        (pct, stage) => {
          setFlashPct(pct);
          setFlashStage(stage);
        },
        (msg) => {
          setFlashLogs((prev) => [...prev.slice(-30), msg]);
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '펌웨어 업로드 실패');
    } finally {
      setBusy(false);
    }
  };

  const handleFlashBuiltin = async () => {
    try {
      const res = await fetch('/firmware/pico_bridge_uno.hex');
      if (!res.ok) throw new Error('내장 브릿지 .hex 파일을 찾을 수 없습니다.');
      const text = await res.text();
      await handleFlashHexText(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : '내장 펌웨어 로드 실패');
    }
  };

  const handleUploadHexFile = async (file: File) => {
    const text = await file.text();
    await handleFlashHexText(text);
  };

  const togglePin = async (pin: number) => {
    const next = !pinStates[pin];
    setPinStates((prev) => ({ ...prev, [pin]: next }));
    await bridge.digitalWrite(pin, next);
  };

  const readAnalogPin = async (idx: number) => {
    const v = await bridge.analogRead(idx);
    setAnalogValues((prev) => ({ ...prev, [idx]: v }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-800/90 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Usb
              className={`w-5 h-5 ${
                status === 'connected-bridge'
                  ? 'text-emerald-400'
                  : status === 'connected-no-bridge'
                  ? 'text-amber-400'
                  : 'text-sky-400'
              }`}
            />
            <div>
              <h2 className="text-sm font-bold text-white">
                🔌 실물 아두이노 연결 & 3초 컷 핀 테스트 (PiCo Bridge)
              </h2>
              <p className="text-[11px] text-slate-400">
                Arduino IDE 없이 웹에서 바로 실물 LED·센서·부저·워터펌프 연결 상태를 확인합니다.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {!supported && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-200">
              ⚠️ 현재 브라우저는 Web Serial API를 지원하지 않습니다. <strong>Chrome</strong> 또는{' '}
              <strong>Edge</strong> 브라우저에서 열어주세요.
            </div>
          )}

          {/* Step 1: USB Connection Bar */}
          <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    status === 'connected-bridge'
                      ? 'bg-emerald-400 animate-pulse'
                      : status === 'connected-no-bridge'
                      ? 'bg-amber-400'
                      : status === 'flashing'
                      ? 'bg-sky-400 animate-ping'
                      : 'bg-slate-600'
                  }`}
                />
                <span className="font-bold text-white">
                  {status === 'connected-bridge'
                    ? '🟢 실물 아두이노 (피코 브릿지) 연결됨'
                    : status === 'connected-no-bridge'
                    ? '🟡 USB 연결됨 (피코 브릿지 미설치)'
                    : status === 'flashing'
                    ? '⚡ 피코 브릿지 펌웨어 설치 중...'
                    : '⚪ 실물 아두이노 미연결'}
                </span>
              </div>
              {statusMessage && <p className="text-[11px] text-slate-300">{statusMessage}</p>}
            </div>

            <div className="flex items-center gap-2">
              {status === 'disconnected' ? (
                <button
                  onClick={handleConnect}
                  disabled={!supported || busy}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold disabled:opacity-50"
                >
                  <Usb className="w-4 h-4" />
                  {busy ? '연결 확인 중...' : 'USB 아두이노 연결'}
                </button>
              ) : (
                <button
                  onClick={handleDisconnect}
                  disabled={busy}
                  className="px-3.5 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200 font-semibold"
                >
                  연결 해제
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 2: PiCo Bridge (.hex) Upload / Install Box */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Zap className="w-4 h-4" />
                  피코 브릿지 펌웨어(.hex) 넣기
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  아두이노 Uno에 <code>pico_bridge</code>가 없을 때, 컴파일된 <code>.hex</code> 파일을
                  선택하면 브라우저에서 바로 보드에 설치합니다.
                </p>
              </div>
              <button
                onClick={handleDownloadIno}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-medium"
                title="Arduino IDE에서 컴파일된 바이너리(.hex)를 만들 수 있는 pico_bridge.ino 원본 다운로드"
              >
                <Download className="w-3.5 h-3.5" />
                pico_bridge.ino 받기
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasBuiltinHex && (
                <button
                  onClick={handleFlashBuiltin}
                  disabled={status === 'disconnected' || busy}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold disabled:opacity-40"
                >
                  <Zap className="w-3.5 h-3.5" />
                  내장 피코 브릿지 자동 설치 (3초)
                </button>
              )}

              <label
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg border font-semibold transition-colors ${
                  status === 'disconnected' || busy
                    ? 'bg-slate-800/50 border-slate-700 text-slate-500 cursor-not-allowed'
                    : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/50 text-sky-200 cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                브릿지 파일(.hex) 선택해서 아두이노에 설치
                <input
                  type="file"
                  accept=".hex"
                  disabled={status === 'disconnected' || busy}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadHexFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {status === 'flashing' && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-sky-300">
                  <span>{flashStage}</span>
                  <span className="font-mono font-bold">{flashPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                    style={{ width: `${flashPct}%` }}
                  />
                </div>
              </div>
            )}

            {flashLogs.length > 0 && (
              <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 font-mono text-[10px] text-slate-400 max-h-28 overflow-y-auto space-y-0.5">
                {flashLogs.map((line, i) => (
                  <div key={i} className="leading-snug break-all">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 3: One-Click Hardware Pin Test Panel (active when bridge is connected) */}
          <div
            className={`p-4 rounded-xl border space-y-3.5 transition-opacity ${
              status === 'connected-bridge'
                ? 'bg-emerald-950/25 border-emerald-500/40'
                : 'bg-slate-950/40 border-slate-800 opacity-50 pointer-events-none'
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                실물 아두이노 핀 테스트
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncWithWebCode}
                  onChange={(e) => onToggleSyncWithWebCode(e.target.checked)}
                  className="accent-emerald-400"
                />
                웹 [코드 실행] 시 실물 아두이노도 동시 실행
              </label>
            </div>

            {/* Free Digital Pin Toggles (D2 ~ D13) */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">
                자유 디지털 핀 ON/OFF (학생이 원하는 핀 어디든 클릭해 바로 테스트):
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((p) => (
                  <button
                    key={p}
                    onClick={() => togglePin(p)}
                    className={`py-1.5 rounded-md font-mono font-bold text-[11px] border transition-colors ${
                      pinStates[p]
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    D{p}
                  </button>
                ))}
              </div>
            </div>

            {/* Free Analog Pin Reader (A0 ~ A5) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-400" />
                  아날로그 센서 실시간 읽기 (A0~A5):
                </span>
                <button
                  onClick={() => setPollingA0((v) => !v)}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                    pollingA0
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800 text-sky-300 hover:bg-slate-700'
                  }`}
                >
                  <RefreshCw className={`w-3 h-3 ${pollingA0 ? 'animate-spin' : ''}`} />
                  A0 자동 측정 {pollingA0 ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <button
                    key={idx}
                    onClick={() => readAnalogPin(idx)}
                    className="py-1.5 px-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-center"
                  >
                    <div className="font-mono text-[10px] text-slate-400">A{idx}</div>
                    <div className="font-mono font-bold text-sky-300 text-xs">
                      {analogValues[idx] !== undefined && analogValues[idx] !== null
                        ? analogValues[idx]
                        : '-'}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
