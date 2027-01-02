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
  FileCode2,
} from 'lucide-react';
import { BridgeStatus, PicoSerialBridge } from '../engine/webSerialBridge';
import { parseIntelHex } from '../engine/stk500Uploader';

interface HardwareBridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  bridge: PicoSerialBridge;
  status: BridgeStatus;
  statusMessage: string;
  syncWithWebCode: boolean;
  onToggleSyncWithWebCode: (enabled: boolean) => void;
  /** Optional pre-built .hex attached to the active module in DB for 1-click flashing */
  moduleHex?: { filename: string; content: string; moduleTitle: string } | null;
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

function formatHardwareError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('no port selected') || lower.includes('notfounderror')) {
    return '포트 선택이 취소되었습니다. USB 케이블이 꽂혀 있는지 확인한 뒤 다시 [USB 보드 연결]을 눌러주세요.';
  }
  if (
    lower.includes('failed to open') ||
    lower.includes('networkerror') ||
    lower.includes('already open') ||
    lower.includes('busy') ||
    lower.includes('access denied')
  ) {
    return '시리얼 포트를 열 수 없습니다. Arduino IDE(시리얼 모니터)나 다른 브라우저 탭에서 포트를 사용 중이라면 닫고 다시 시도해 주세요.';
  }
  if (
    lower.includes('sync') ||
    lower.includes('stk500') ||
    lower.includes('timeout') ||
    lower.includes('bootloader') ||
    lower.includes('응답')
  ) {
    return `부트로더 응답 실패 (${raw}). ① 데이터 전송용 USB 케이블인지 확인 ② CH340 드라이버 설치 여부 확인 ③ 보드의 D0/D1 핀에 선이 꽂혀 있다면 잠시 빼고 다시 시도해 주세요.`;
  }
  return raw || fallback;
}

export const HardwareBridgeModal: React.FC<HardwareBridgeModalProps> = ({
  isOpen,
  onClose,
  bridge,
  status,
  statusMessage,
  syncWithWebCode,
  onToggleSyncWithWebCode,
  moduleHex = null,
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
  const [selectedSketchHex, setSelectedSketchHex] = useState<{
    name: string;
    text: string;
    bytes: number;
  } | null>(null);
  const [moduleHexSuccessMsg, setModuleHexSuccessMsg] = useState<string | null>(null);
  const [manualHexSuccessMsg, setManualHexSuccessMsg] = useState<string | null>(null);

  // Check if a pre-compiled public/firmware/pico_bridge_uno.hex exists on the server
  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    fetch('/firmware/pico_bridge_uno.hex', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return false;
        const text = await res.text();
        return text.trimStart().startsWith(':');
      })
      .then((ok) => setHasBuiltinHex(ok))
      .catch(() => {
        if (!controller.signal.aborted) setHasBuiltinHex(false);
      });
    return () => controller.abort();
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
      setError(formatHardwareError(err, 'USB 연결에 실패했습니다.'));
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
      setError(formatHardwareError(err, '펌웨어 업로드에 실패했습니다.'));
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

  const handleSelectSketchHexFile = async (file: File) => {
    setError(null);
    setManualHexSuccessMsg(null);
    try {
      const text = await file.text();
      const parsed = parseIntelHex(text);
      setSelectedSketchHex({
        name: file.name,
        text,
        bytes: parsed.byteLength,
      });
    } catch (err) {
      setSelectedSketchHex(null);
      setError(formatHardwareError(err, '유효한 Arduino IDE .hex 파일이 아닙니다.'));
    }
  };

  const handleFlashSketchHex = async () => {
    if (!selectedSketchHex) return;
    setError(null);
    setManualHexSuccessMsg(null);
    setBusy(true);
    setFlashPct(0);
    setFlashStage(`${selectedSketchHex.name} 업로드 준비 중...`);
    setFlashLogs([]);
    try {
      await bridge.flashSketchHex(
        selectedSketchHex.text,
        selectedSketchHex.name,
        (pct, stage) => {
          setFlashPct(pct);
          setFlashStage(stage);
        },
        (msg) => {
          setFlashLogs((prev) => [...prev.slice(-30), msg]);
        }
      );
      setManualHexSuccessMsg(
        `${selectedSketchHex.name} (${selectedSketchHex.bytes.toLocaleString()} bytes) 아두이노 업로드 완료! 보드에서 바로 실행 중입니다.`
      );
    } catch (err) {
      setError(formatHardwareError(err, '스케치(.hex) 업로드에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const handleFlashModuleHexOneClick = async () => {
    if (!moduleHex) return;
    setError(null);
    setModuleHexSuccessMsg(null);
    setBusy(true);
    setFlashPct(0);
    setFlashStage(`${moduleHex.filename} 업로드 준비 중...`);
    setFlashLogs([]);
    try {
      if (status === 'disconnected') {
        await bridge.connect();
      }
      const parsed = parseIntelHex(moduleHex.content);
      await bridge.flashSketchHex(
        moduleHex.content,
        moduleHex.filename,
        (pct, stage) => {
          setFlashPct(pct);
          setFlashStage(stage);
        },
        (msg) => {
          setFlashLogs((prev) => [...prev.slice(-30), msg]);
        }
      );
      setModuleHexSuccessMsg(
        `✅ 업로드 완료! ${moduleHex.filename} (${parsed.byteLength.toLocaleString()} bytes)가 아두이노 보드에서 바로 동작 중입니다.`
      );
    } catch (err) {
      setError(formatHardwareError(err, '모듈 확인 코드(.hex) 업로드에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const togglePin = async (pin: number) => {
    const next = !pinStates[pin];
    setPinStates((prev) => ({ ...prev, [pin]: next }));
    await bridge.digitalWrite(pin, next);
  };

  const turnOffAllPins = async () => {
    const nextStates: Record<number, boolean> = {};
    for (let p = 2; p <= 13; p++) {
      nextStates[p] = false;
    }
    setPinStates(nextStates);
    for (let p = 2; p <= 13; p++) {
      if (pinStates[p]) {
        await bridge.digitalWrite(p, false);
      }
    }
  };

  const readAnalogPin = async (idx: number) => {
    const v = await bridge.analogRead(idx);
    setAnalogValues((prev) => ({ ...prev, [idx]: v }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-[#0F172A]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E0F5FE] flex items-center justify-center">
              <Usb
                className={`w-4 h-4 ${
                  status === 'connected-bridge'
                    ? 'text-emerald-600'
                    : status === 'connected-no-bridge'
                    ? 'text-amber-600'
                    : 'text-[#02A2EC]'
                }`}
              />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                보드 연결 · 핀 테스트 (PiCo Bridge)
              </h2>
              <p className="text-[11px] text-slate-500">
                코딩 전 웹에서 바로 보드와 핀 연결 상태를 확인합니다.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs bg-slate-50/40">
          {!supported && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
              현재 브라우저는 Web Serial API를 지원하지 않습니다. <strong>Chrome</strong> 또는{' '}
              <strong>Edge</strong> 브라우저에서 열어주세요.
            </div>
          )}

          {/* Step 1: USB Connection Bar */}
          <div className="p-4 rounded-xl bg-white border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    status === 'connected-bridge'
                      ? 'bg-[#2DD48F] animate-pulse'
                      : status === 'connected-no-bridge'
                      ? 'bg-[#FBBF24]'
                      : status === 'flashing'
                      ? 'bg-[#02A2EC] animate-ping'
                      : 'bg-slate-300'
                  }`}
                />
                <span className="font-bold text-[#0F172A]">
                  {status === 'connected-bridge'
                    ? '보드 (피코 브릿지) 연결됨'
                    : status === 'connected-no-bridge'
                    ? 'USB 연결됨 (피코 브릿지 미설치)'
                    : status === 'flashing'
                    ? '피코 브릿지 펌웨어 설치 중...'
                    : '보드 미연결'}
                </span>
              </div>
              {statusMessage && <p className="text-[11px] text-slate-500">{statusMessage}</p>}
            </div>

            <div className="flex items-center gap-2">
              {status === 'disconnected' ? (
                <button
                  onClick={handleConnect}
                  disabled={!supported || busy}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-semibold disabled:opacity-50 transition-colors"
                >
                  <Usb className="w-4 h-4" />
                  {busy ? '연결 확인 중...' : 'USB 연결'}
                </button>
              ) : (
                <button
                  onClick={handleDisconnect}
                  disabled={busy}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold"
                >
                  연결 해제
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Module DB-Attached .hex One-Click Upload Card (Hero Action) */}
          {moduleHex && (
            <div className="p-4 rounded-xl bg-gradient-to-br from-[#E0F5FE] to-emerald-50 border-2 border-[#02A2EC]/40 space-y-2.5">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <div className="text-sm font-extrabold text-[#0F172A] flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-[#0284C7]" />
                    이 단계 확인 코드 보드에 바로 업로드
                  </div>
                  <p className="text-[11px] text-slate-600">
                    <strong>{moduleHex.moduleTitle}</strong> · 첨부 파일:{' '}
                    <span className="font-mono font-bold text-[#0369A1]">{moduleHex.filename}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleFlashModuleHexOneClick}
                  disabled={!supported || busy}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] disabled:opacity-50 text-white font-extrabold text-xs shadow-sm transition-colors whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  {busy
                    ? '업로드 중...'
                    : status === 'disconnected'
                    ? 'USB 연결 후 바로 업로드'
                    : '보드에 바로 업로드'}
                </button>
              </div>
              {moduleHexSuccessMsg && (
                <div className="p-2.5 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                  {moduleHexSuccessMsg}
                </div>
              )}
              {busy && flashStage && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#0369A1]">
                    <span>{flashStage}</span>
                    <span>{Math.round(flashPct)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white overflow-hidden">
                    <div
                      className="h-full bg-[#02A2EC] transition-all"
                      style={{ width: `${Math.min(100, Math.max(4, flashPct))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: PiCo Bridge (.hex) Upload / Install Box */}
          <div className="p-4 rounded-xl bg-white border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#FBBF24]" />
                  피코 브릿지 펌웨어(.hex) 설치
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  보드에 <code>pico_bridge</code>가 없을 때, <code>.hex</code> 파일을 선택하면 브라우저에서 바로 설치합니다.
                </p>
              </div>
              <button
                onClick={handleDownloadIno}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium"
                title="pico_bridge.ino 원본 다운로드"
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
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FBBF24] hover:bg-amber-400 text-[#0F172A] font-bold disabled:opacity-40 transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  내장 피코 브릿지 자동 설치 (3초)
                </button>
              )}

              <label
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-semibold transition-colors ${
                  status === 'disconnected' || busy
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-[#E0F5FE] hover:bg-[#BAE6FD] border-[#02A2EC]/40 text-[#0284C7] cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                브릿지 파일(.hex) 선택해 설치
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
                <div className="flex justify-between text-[11px] text-[#0284C7] font-medium">
                  <span>{flashStage}</span>
                  <span className="font-mono font-bold">{flashPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#02A2EC] transition-all"
                    style={{ width: `${flashPct}%` }}
                  />
                </div>
              </div>
            )}

            {flashLogs.length > 0 && (
              <div className="p-2.5 rounded-lg bg-[#0F172A] border border-slate-800 font-mono text-[10px] text-slate-300 max-h-28 overflow-y-auto space-y-0.5">
                {flashLogs.map((line, i) => (
                  <div key={i} className="leading-snug break-all">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 2.5: Direct Arduino IDE Sketch (.hex) Upload to Board */}
          <div className="p-4 rounded-xl bg-white border border-[#BAE6FD] space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                  <FileCode2 className="w-4 h-4 text-[#02A2EC]" />
                  Arduino IDE 컴파일 파일(.hex) 아두이노에 직접 업로드
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Arduino IDE에서 <strong>스케치 → 컴파일된 바이너리 내보내기</strong>로 만든 <code>.hex</code> 파일을 선택해 보드에 바로 다운로드(업로드)합니다.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-semibold transition-colors ${
                  busy
                    ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700 cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                {selectedSketchHex ? '다른 .hex 파일 선택' : '.hex 파일 선택'}
                <input
                  type="file"
                  accept=".hex"
                  disabled={busy}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectSketchHexFile(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={handleFlashSketchHex}
                disabled={status === 'disconnected' || busy || !selectedSketchHex}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#02A2EC] hover:bg-[#0284C7] text-white font-bold disabled:opacity-40 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                아두이노에 업로드
              </button>

              {selectedSketchHex && (
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#E0F5FE] text-[#0369A1] border border-[#BAE6FD]">
                  {selectedSketchHex.name} ({selectedSketchHex.bytes.toLocaleString()} B)
                </span>
              )}
            </div>

            {manualHexSuccessMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-[#2DD48F]/60 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{manualHexSuccessMsg}</span>
              </div>
            )}

            <p className="text-[10.5px] text-slate-400">
              ※ 일반 스케치(.hex)를 업로드하면 보드가 해당 스케치를 단독 실행합니다. 나중에 웹 실시간 핀 테스트가 다시 필요하면 위의 [내장 피코 브릿지 자동 설치]를 눌러주세요.
            </p>
          </div>

          {/* Step 3: One-Click Hardware Pin Test Panel (active when bridge is connected) */}
          <div
            className={`p-4 rounded-xl border space-y-3.5 transition-opacity ${
              status === 'connected-bridge'
                ? 'bg-emerald-50/60 border-[#2DD48F]/60'
                : 'bg-white border-slate-200/80 opacity-50 pointer-events-none'
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#2DD48F]" />
                실물 핀 테스트
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncWithWebCode}
                  onChange={(e) => onToggleSyncWithWebCode(e.target.checked)}
                  className="accent-[#02A2EC]"
                />
                웹 [코드 실행] 시 실물 하드웨어도 동시 실행
              </label>
            </div>

            {/* Free Digital Pin Toggles (D2 ~ D13) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  디지털 핀 ON/OFF (원하는 핀을 클릭해 바로 테스트):
                </span>
                <button
                  type="button"
                  onClick={turnOffAllPins}
                  disabled={!Object.values(pinStates).some(Boolean)}
                  className="px-2 py-0.5 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-[10px] font-semibold text-slate-600 disabled:opacity-40 transition-colors"
                >
                  모든 핀 OFF
                </button>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((p) => (
                  <button
                    key={p}
                    onClick={() => togglePin(p)}
                    className={`py-1.5 rounded-lg font-mono font-bold text-[11px] border transition-colors ${
                      pinStates[p]
                        ? 'bg-[#2DD48F] text-[#0F172A] border-emerald-400'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#02A2EC]'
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
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-[#02A2EC]" />
                  아날로그 센서 실시간 읽기 (A0~A5):
                </span>
                <button
                  onClick={() => setPollingA0((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    pollingA0
                      ? 'bg-[#02A2EC] text-white'
                      : 'bg-white border border-slate-200 text-[#0284C7] hover:bg-slate-50'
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
                    className="py-1.5 px-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-center"
                  >
                    <div className="font-mono text-[10px] text-slate-400">A{idx}</div>
                    <div className="font-mono font-bold text-[#0284C7] text-xs">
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
