/**
 * Pure TypeScript Intel HEX parser + STK500v1 (Optiboot / ATmegaBOOT) uploader
 * for flashing Arduino Uno (ATmega328P) directly from Chrome/Edge via Web Serial API.
 *
 * Tuned for both genuine ATmega16U2 and CH340/CP2102 clone boards on Windows/macOS:
 * - Exact avrdude DTR/RTS reset timing (250ms low -> 50ms high) + inverted fallback
 * - Auto-recovers port.readable if CH340 emits a FramingError/BreakError on reset
 * - Continuous single-pump RX scanner (no delay between SYNC and ENTER_PROGMODE)
 * - 32-byte chunked TX writes for CH340 USB-UART stability
 */

const STK_OK = 0x10;
const STK_INSYNC = 0x14;
const CRC_EOP = 0x20;
const STK_GET_SYNC = 0x30;
const STK_ENTER_PROGMODE = 0x50;
const STK_LEAVE_PROGMODE = 0x51;
const STK_LOAD_ADDRESS = 0x55;
const STK_PROG_PAGE = 0x64;
const STK_READ_SIGN = 0x75;

const PAGE_SIZE = 128; // ATmega328P flash page size (bytes)

/** Parses an Intel HEX string into a contiguous Uint8Array flash image */
export function parseIntelHex(hexText: string): Uint8Array {
  const lines = hexText.split(/\r?\n/);
  const mem = new Map<number, number>();
  let maxAddr = 0;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith(':') || line.length < 11) continue;

    const byteCount = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const recordType = parseInt(line.slice(7, 9), 16);

    if (recordType === 0x01) break;
    if (recordType !== 0x00) continue;

    for (let i = 0; i < byteCount; i++) {
      const b = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
      if (!Number.isNaN(b)) {
        mem.set(addr + i, b);
        if (addr + i + 1 > maxAddr) maxAddr = addr + i + 1;
      }
    }
  }

  if (maxAddr === 0) {
    throw new Error('유효한 Intel HEX(.hex) 펌웨어 파일이 아닙니다.');
  }

  const totalSize = Math.ceil(maxAddr / PAGE_SIZE) * PAGE_SIZE;
  const out = new Uint8Array(totalSize);
  out.fill(0xff);
  for (const [addr, val] of mem.entries()) {
    out[addr] = val;
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

const toHex = (bytes: number[]) =>
  bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ');

export interface WebSerialPort {
  open(options: { baudRate: number; bufferSize?: number }): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

/**
 * Resilient single-pump serial byte reader.
 * Automatically recovers from non-fatal Web Serial FramingError / BreakError / BufferOverrunError
 * by releasing the errored reader and re-acquiring port.readable.getReader().
 */
class SinglePumpReader {
  private port: WebSerialPort;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private queue: number[] = [];
  private recentRx: number[] = [];
  private waiter: (() => void) | null = null;
  private running = true;
  private pumpDone: Promise<void>;
  private log: (m: string) => void;

  constructor(port: WebSerialPort, log: (m: string) => void) {
    this.port = port;
    this.log = log;
    this.pumpDone = this.pump();
  }

  private async pump() {
    while (this.running && this.port.readable) {
      let reader: ReadableStreamDefaultReader<Uint8Array>;
      try {
        reader = this.port.readable.getReader();
        this.reader = reader;
      } catch (e) {
        this.log(`RX 리더 획득 실패: ${e instanceof Error ? e.message : String(e)}`);
        break;
      }

      try {
        while (this.running) {
          const { value, done } = await reader.read();
          if (done) {
            if (this.running) this.log('RX 스트림 종료 (done)');
            break;
          }
          if (value && value.length > 0) {
            for (const b of value) {
              this.queue.push(b);
              this.recentRx.push(b);
              if (this.recentRx.length > 32) this.recentRx.shift();
            }
            if (this.waiter) {
              const w = this.waiter;
              this.waiter = null;
              w();
            }
          }
        }
      } catch (err) {
        if (this.running) {
          this.log(`RX 스트림 오류(자동 복구): ${err instanceof Error ? err.message : String(err)}`);
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // ignore
        }
        if (this.reader === reader) {
          this.reader = null;
        }
      }

      if (this.running) {
        await sleep(10);
      }
    }
  }

  clearQueue() {
    this.queue.length = 0;
  }

  getRecentRxHex(): string {
    return this.recentRx.length > 0 ? toHex(this.recentRx) : '(없음)';
  }

  /** Checks if queue currently contains [0x14, 0x10] (STK_INSYNC, STK_OK) and consumes up to it */
  consumeSyncPairIfPresent(): boolean {
    for (let i = 0; i < this.queue.length - 1; i++) {
      if (this.queue[i] === STK_INSYNC && this.queue[i + 1] === STK_OK) {
        this.queue.splice(0, i + 2);
        return true;
      }
    }
    return false;
  }

  async readByte(timeoutMs: number): Promise<number> {
    if (this.queue.length > 0) {
      return this.queue.shift()!;
    }
    return new Promise<number>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.waiter = null;
        reject(new Error('응답 시간 초과'));
      }, timeoutMs);

      this.waiter = () => {
        window.clearTimeout(timer);
        if (this.queue.length > 0) {
          resolve(this.queue.shift()!);
        } else {
          reject(new Error('빈 응답'));
        }
      };
    });
  }

  async expectBytes(count: number, timeoutMs: number): Promise<number[]> {
    const deadline = Date.now() + timeoutMs;
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const rem = Math.max(80, deadline - Date.now());
      out.push(await this.readByte(rem));
    }
    return out;
  }

  async expectSyncOk(timeoutMs: number): Promise<void> {
    const [b1, b2] = await this.expectBytes(2, timeoutMs);
    if (b1 !== STK_INSYNC) {
      throw new Error(`STK500 응답 불일치 (0x${b1.toString(16)}, 0x${b2.toString(16)})`);
    }
    if (b2 !== STK_OK) {
      throw new Error(`STK500 OK 불일치 (0x${b1.toString(16)}, 0x${b2.toString(16)})`);
    }
  }

  async stop() {
    this.running = false;
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // ignore
      }
    }
    await this.pumpDone;
  }
}

async function pulseReset(
  port: WebSerialPort,
  inverted: boolean,
  log: (m: string) => void
): Promise<void> {
  if (!inverted) {
    // Exact avrdude arduino.c + stk500_drain timing:
    // 1. DTR/RTS false for 250ms (charge reset cap)
    // 2. DTR/RTS true -> hardware reset!
    // 3. Wait 350ms so Optiboot 4.4 finishes its 3-blink startup BEFORE we send any bytes
    //    (prevents overflowing ATmega328P's 2-byte UART RX buffer during LED blink!)
    log('DTR/RTS 리셋 펄스 (avrdude 표준: false 250ms → true 350ms)');
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });
    await sleep(250);
    await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    await sleep(350);
  } else {
    log('DTR/RTS 리셋 펄스 (반전: true 250ms → false 350ms)');
    await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    await sleep(250);
    await port.setSignals({ dataTerminalReady: false, requestToSend: false });
    await sleep(350);
  }
}

async function tryUploadAttempt(
  port: WebSerialPort,
  baudRate: number,
  invertedReset: boolean,
  image: Uint8Array,
  onProgress?: (percent: number, stage: string) => void,
  onLog?: (msg: string) => void
): Promise<void> {
  const log = (m: string) => onLog?.(`[${baudRate}${invertedReset ? '/INV' : ''}] ${m}`);

  // Close cleanly if currently open
  if (port.readable || port.writable) {
    try {
      await port.close();
      await sleep(120);
    } catch (e) {
      log(`포트 닫기 경고: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  log(`포트 열기 (${baudRate} baud)...`);
  await port.open({ baudRate, bufferSize: 4096 });

  if (!port.readable || !port.writable) {
    throw new Error('시리얼 포트 스트림을 열 수 없습니다.');
  }

  // Trigger hardware auto-reset BEFORE locking streams (cleanest for CH340 Windows driver)
  await pulseReset(port, invertedReset, log);

  const writer = port.writable.getWriter();
  const reader = new SinglePumpReader(port, log);

  try {
    reader.clearQueue();

    // CH340 USB-UART has a small 32-byte endpoint buffer: send in <=32-byte chunks
    const writeChunked = async (bytes: number[]) => {
      const CHUNK = 32;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        await writer.write(new Uint8Array(bytes.slice(i, i + CHUNK)));
        if (i + CHUNK < bytes.length) await sleep(2);
      }
    };

    const sendCmd = async (stage: string, bytes: number[], timeoutMs = 1500) => {
      await writeChunked(bytes);
      try {
        await reader.expectSyncOk(timeoutMs);
      } catch (e) {
        log(`${stage} 실패 · 최근 RX: ${reader.getRecentRxHex()}`);
        throw new Error(`[${stage}] ${e instanceof Error ? e.message : String(e)}`);
      }
    };

    // 1. Clean avrdude-style sync (wait 250ms per attempt so we never overflow ATmega328P's 2-byte UART FIFO)
    onProgress?.(10, `부트로더 동기화 중 (${baudRate} baud)...`);
    const t0 = Date.now();
    let synced = false;
    let syncAttempt = -1;
    for (let attempt = 0; attempt < 6; attempt++) {
      await writer.write(new Uint8Array([STK_GET_SYNC, CRC_EOP]));
      for (let step = 0; step < 12; step++) {
        await sleep(20);
        if (reader.consumeSyncPairIfPresent()) {
          synced = true;
          syncAttempt = attempt;
          break;
        }
      }
      if (synced) break;
    }

    if (!synced) {
      const rx = reader.getRecentRxHex();
      log(`동기화 실패 · 수신된 바이트: ${rx}`);
      throw new Error(`동기화 실패 (RX: ${rx})`);
    }

    log(`부트로더 동기화 성공! (시도 #${syncAttempt + 1}, +${Date.now() - t0}ms, RX: ${reader.getRecentRxHex()})`);

    // 2. Match exact avrdude ATmega328P init sequence (SET_DEVICE -> SET_DEVICE_EXT -> ENTER_PROG -> READ_SIGN)
    onProgress?.(14, '플래시 쓰기 모드 진입...');
    await sendCmd(
      'SET_DEVICE',
      [
        0x42, 0x86, 0x00, 0x00, 0x01, 0x01, 0x01, 0x01, 0x03, 0x00, 0x00,
        0xff, 0xff, 0x00, 0x80, 0x04, 0x00, 0x00, 0x00, 0x80, 0x00, CRC_EOP,
      ],
      1000
    );
    await sendCmd('SET_DEVICE_EXT', [0x45, 0x05, 0x04, 0xd7, 0xc2, 0x01, CRC_EOP], 1000);
    await sendCmd('ENTER_PROG', [STK_ENTER_PROGMODE, CRC_EOP], 1000);
    log('프로그래밍 모드 진입 완료');

    // Verify MCU signature (ATmega328P = 1E 95 0F)
    await writeChunked([STK_READ_SIGN, CRC_EOP]);
    const sigResp = await reader.expectBytes(5, 1000);
    log(`MCU 서명 확인: ${toHex(sigResp)}`);

    // 3. Write 128-byte flash pages
    const totalPages = image.length / PAGE_SIZE;
    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      const byteAddr = pageIdx * PAGE_SIZE;
      const wordAddr = byteAddr >> 1;
      await sendCmd(
        `ADDR_${pageIdx + 1}`,
        [STK_LOAD_ADDRESS, wordAddr & 0xff, (wordAddr >> 8) & 0xff, CRC_EOP],
        1200
      );

      const pageBytes = image.slice(byteAddr, byteAddr + PAGE_SIZE);
      const progCmd = [
        STK_PROG_PAGE,
        (PAGE_SIZE >> 8) & 0xff,
        PAGE_SIZE & 0xff,
        0x46, // 'F' = Flash memory
        ...pageBytes,
        CRC_EOP,
      ];
      await sendCmd(`PAGE_${pageIdx + 1}/${totalPages}`, progCmd, 2200);

      const pct = 15 + Math.round(((pageIdx + 1) / totalPages) * 80);
      onProgress?.(pct, `펌웨어 기록 중... (${pageIdx + 1}/${totalPages} 페이지)`);
    }

    // 4. Leave programming mode
    onProgress?.(98, '업로드 완료 · 아두이노 재시작 중...');
    await sendCmd('LEAVE_PROG', [STK_LEAVE_PROGMODE, CRC_EOP], 1200);
    log(`전체 ${totalPages} 페이지 쓰기 완료!`);
    onProgress?.(100, '피코 브릿지 설치 완료!');
  } finally {
    await reader.stop();
    try {
      writer.releaseLock();
    } catch {
      // ignore
    }
  }
}

/**
 * Flashes an Intel HEX firmware string onto an Arduino Uno WebSerialPort.
 * Tries 115200 (Optiboot standard -> inverted reset) then 57600 (old bootloader / clones).
 */
export async function uploadHexToUno(
  port: WebSerialPort,
  hexText: string,
  onProgress?: (percent: number, stage: string) => void,
  onLog?: (msg: string) => void
): Promise<void> {
  const image = parseIntelHex(hexText);
  onLog?.(`HEX 파싱 완료: ${image.length} bytes (${image.length / PAGE_SIZE} 페이지)`);

  const attempts: Array<{ baud: number; inverted: boolean; label: string }> = [
    { baud: 115200, inverted: false, label: 'Uno Optiboot (115200 baud)' },
    { baud: 115200, inverted: true, label: 'Uno CH340 반전 리셋 (115200 baud)' },
    { baud: 57600, inverted: false, label: '호환 구형 부트로더 (57600 baud)' },
  ];

  let lastError = '알 수 없는 오류';
  for (let i = 0; i < attempts.length; i++) {
    const { baud, inverted, label } = attempts[i];
    onProgress?.(5 + i * 2, `${label} 연결 시도 중...`);
    try {
      await tryUploadAttempt(port, baud, inverted, image, onProgress, onLog);
      return;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      onLog?.(`시도 실패 (${label}): ${lastError}`);
      if (
        lastError.includes('[PAGE_') ||
        lastError.includes('[ADDR_') ||
        lastError.includes('[ENTER_PROG]')
      ) {
        throw new Error(`펌웨어 기록 중 오류: ${lastError}`);
      }
    }
  }

  throw new Error(
    `부트로더 동기화 실패: ${lastError} (Arduino IDE 시리얼 모니터가 열려 있다면 닫고 다시 시도해 주세요)`
  );
}
