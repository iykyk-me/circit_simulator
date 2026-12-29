import { uploadHexToUno, WebSerialPort } from './stk500Uploader';

export type BridgeStatus = 'disconnected' | 'connected-no-bridge' | 'connected-bridge' | 'flashing';

declare global {
  interface Navigator {
    serial?: {
      requestPort: () => Promise<WebSerialPort>;
      addEventListener?: (type: string, listener: EventListener) => void;
      removeEventListener?: (type: string, listener: EventListener) => void;
    };
  }
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * Web Serial controller for communicating with a real Arduino Uno running `pico_bridge.ino`.
 */
export class PicoSerialBridge {
  private port: WebSerialPort | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private readLoopActive = false;
  private readLoopPromise: Promise<void> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private rxBuffer = '';
  private lineListeners: Array<(line: string) => void> = [];
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private isIntentionalDisconnect = false;
  private isFlashing = false;

  /** Latest analog readings A0..A5 cached from real hardware */
  public analogCache: Record<string, number> = {};
  public status: BridgeStatus = 'disconnected';
  private onStatusChange: (status: BridgeStatus, message?: string) => void;
  private onUnexpectedDisconnect?: () => void;

  constructor(
    onStatusChange: (status: BridgeStatus, message?: string) => void,
    onUnexpectedDisconnect?: () => void
  ) {
    this.onStatusChange = onStatusChange;
    this.onUnexpectedDisconnect = onUnexpectedDisconnect;
  }

  private handlePortDisconnect = (ev: Event) => {
    const target: unknown = ev.target;
    if (this.port && target === this.port) {
      this.handleUnexpectedDisconnect();
    }
  };

  private handleUnexpectedDisconnect() {
    if (!this.port || this.isIntentionalDisconnect || this.isFlashing) return;
    navigator.serial?.removeEventListener?.('disconnect', this.handlePortDisconnect);
    this.readLoopActive = false;
    this.readLoopPromise = null;
    this.reader = null;
    this.writer = null;
    this.port = null;
    this.writeQueue = Promise.resolve();
    this.analogCache = {};
    this.lineListeners = [];
    this.setStatus('disconnected', '실물 아두이노 연결이 끊어졌습니다. USB 케이블을 확인해 주세요.');
    this.onUnexpectedDisconnect?.();
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean(navigator.serial);
  }

  private setStatus(status: BridgeStatus, message?: string) {
    this.status = status;
    this.onStatusChange(status, message);
  }

  async connect(): Promise<BridgeStatus> {
    if (!PicoSerialBridge.isSupported()) {
      throw new Error('이 브라우저는 Web Serial API를 지원하지 않습니다. Chrome 또는 Edge를 사용해 주세요.');
    }

    await this.disconnect();

    const port = await navigator.serial!.requestPort();
    await port.open({ baudRate: 115200 });
    this.port = port;
    navigator.serial?.addEventListener?.('disconnect', this.handlePortDisconnect);

    // Wait for Arduino Uno auto-reset after opening serial port
    await sleep(1600);
    this.startReadLoop();

    const hasBridge = await this.ping(1400);
    if (hasBridge) {
      this.setStatus('connected-bridge', '피코 브릿지 확인됨! 실물 아두이노와 연결되었습니다.');
    } else {
      this.setStatus(
        'connected-no-bridge',
        'USB는 연결되었으나 피코 브릿지가 감지되지 않았습니다. 아래에서 브릿지(.hex)를 설치해 주세요.'
      );
    }
    return this.status;
  }

  private startReadLoop() {
    if (!this.port?.readable || !this.port?.writable) return;
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.readLoopActive = true;

    this.readLoopPromise = (async () => {
      try {
        while (this.readLoopActive && this.reader) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (!value) continue;
          this.rxBuffer += this.decoder.decode(value, { stream: true });
          const lines = this.rxBuffer.split(/\r?\n/);
          this.rxBuffer = lines.pop() || '';
          for (const raw of lines) {
            const line = raw.trim();
            if (!line) continue;
            // Cache analog readings like "A0:742"
            const m = line.match(/^A([0-5]):(\d+)$/);
            if (m) {
              this.analogCache[`A${m[1]}`] = parseInt(m[2], 10);
            }
            for (const fn of [...this.lineListeners]) fn(line);
          }
        }
      } catch {
        // stream closed or device disconnected
      } finally {
        if (this.readLoopActive && !this.isIntentionalDisconnect && !this.isFlashing) {
          this.handleUnexpectedDisconnect();
        }
      }
    })();
  }

  private async stopReadLoop() {
    this.readLoopActive = false;
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // ignore
      }
      if (this.readLoopPromise) {
        try {
          await this.readLoopPromise;
        } catch {
          // ignore
        }
        this.readLoopPromise = null;
      }
      try {
        this.reader.releaseLock();
      } catch {
        // ignore
      }
      this.reader = null;
    }
    if (this.writer) {
      try {
        this.writer.releaseLock();
      } catch {
        // ignore
      }
      this.writer = null;
    }
    this.writeQueue = Promise.resolve();
  }

  async sendLine(line: string) {
    const task = this.writeQueue.then(async () => {
      if (!this.writer) return;
      try {
        await this.writer.write(this.encoder.encode(`${line}\n`));
        await sleep(4);
      } catch (err) {
        if (!this.isIntentionalDisconnect && !this.isFlashing) {
          this.handleUnexpectedDisconnect();
        }
        throw err;
      }
    });
    this.writeQueue = task.catch(() => {});
    return task;
  }

  waitForLine(predicate: (line: string) => boolean, timeoutMs = 1000): Promise<string | null> {
    return new Promise((resolve) => {
      let done = false;
      const timer = window.setTimeout(() => {
        if (done) return;
        done = true;
        this.lineListeners = this.lineListeners.filter((f) => f !== listener);
        resolve(null);
      }, timeoutMs);

      const listener = (line: string) => {
        if (done) return;
        if (predicate(line)) {
          done = true;
          window.clearTimeout(timer);
          this.lineListeners = this.lineListeners.filter((f) => f !== listener);
          resolve(line);
        }
      };
      this.lineListeners.push(listener);
    });
  }

  async ping(timeoutMs = 1200): Promise<boolean> {
    for (let i = 0; i < 2; i++) {
      const wait = this.waitForLine((l) => l === 'PONG' || l === 'PICO_BRIDGE_READY', timeoutMs / 2);
      await this.sendLine('PING');
      const res = await wait;
      if (res) return true;
    }
    return false;
  }

  async pinMode(pinNum: number, mode: 'OUTPUT' | 'INPUT' | 'INPUT_PULLUP') {
    if (this.status !== 'connected-bridge') return;
    const code = mode === 'OUTPUT' ? 'O' : mode === 'INPUT_PULLUP' ? 'U' : 'I';
    await this.sendLine(`M ${pinNum} ${code}`);
  }

  async digitalWrite(pinNum: number, high: boolean) {
    if (this.status !== 'connected-bridge') return;
    await this.sendLine(`W ${pinNum} ${high ? 1 : 0}`);
  }

  async analogWrite(pinNum: number, val: number) {
    if (this.status !== 'connected-bridge') return;
    await this.sendLine(`P ${pinNum} ${Math.max(0, Math.min(255, Math.round(val)))}`);
  }

  async analogRead(analogIndex: number): Promise<number | null> {
    if (this.status !== 'connected-bridge') return null;
    const prefix = `A${analogIndex}:`;
    const wait = this.waitForLine((l) => l.startsWith(prefix), 500);
    await this.sendLine(`R ${analogIndex}`);
    const line = await wait;
    if (!line) return this.analogCache[`A${analogIndex}`] ?? null;
    const val = parseInt(line.slice(prefix.length), 10);
    if (!Number.isNaN(val)) {
      this.analogCache[`A${analogIndex}`] = val;
      return val;
    }
    return null;
  }

  /** Flashes a compiled Intel HEX bridge firmware directly onto the connected Uno */
  async flashBridgeHex(
    hexText: string,
    onProgress?: (percent: number, stage: string) => void,
    onLog?: (msg: string) => void
  ): Promise<boolean> {
    if (!this.port) {
      throw new Error('먼저 [USB 아두이노 연결] 버튼으로 보드를 연결해 주세요.');
    }

    this.isFlashing = true;
    this.setStatus('flashing', '피코 브릿지 펌웨어 업로드 중...');
    await this.stopReadLoop();

    try {
      await uploadHexToUno(this.port, hexText, onProgress, onLog);
      // Cleanly reopen port at 115200 baud so port.readable is fresh for pico_bridge!
      try {
        await this.port.close();
      } catch {
        // ignore
      }
      await sleep(150);
      await this.port.open({ baudRate: 115200 });
      await sleep(1600);
      this.startReadLoop();
      const ok = await this.ping(1500);
      if (ok) {
        this.setStatus('connected-bridge', '🎉 피코 브릿지 설치 및 연결 완료!');
        return true;
      }
      this.setStatus(
        'connected-no-bridge',
        '업로드는 완료되었으나 PING 응답이 없습니다. 보드를 다시 연결해 주세요.'
      );
      return false;
    } catch (err) {
      try {
        await this.port.close();
      } catch {
        // ignore
      }
      try {
        await sleep(100);
        await this.port.open({ baudRate: 115200 });
        this.startReadLoop();
      } catch {
        // ignore
      }
      this.setStatus('connected-no-bridge', err instanceof Error ? err.message : '업로드 실패');
      throw err;
    } finally {
      this.isFlashing = false;
    }
  }

  /** Flashes a user-compiled Arduino IDE Intel HEX (.hex) sketch directly onto the connected Uno */
  async flashSketchHex(
    hexText: string,
    fileName?: string,
    onProgress?: (percent: number, stage: string) => void,
    onLog?: (msg: string) => void
  ): Promise<boolean> {
    if (!this.port) {
      throw new Error('먼저 [USB 연결] 버튼으로 아두이노 보드를 연결해 주세요.');
    }

    const label = fileName ? `${fileName}` : '스케치(.hex)';
    this.isFlashing = true;
    this.setStatus('flashing', `${label} 아두이노 업로드 중...`);
    await this.stopReadLoop();

    try {
      await uploadHexToUno(this.port, hexText, onProgress, onLog);
      try {
        await this.port.close();
      } catch {
        // ignore
      }
      await sleep(150);
      // Reopen at standard 9600 baud so the Uno resets cleanly and runs the uploaded sketch
      await this.port.open({ baudRate: 9600 });
      await sleep(300);
      this.startReadLoop();
      this.setStatus(
        'connected-no-bridge',
        `🎉 ${label} 아두이노 업로드 완료! 보드에서 바로 실행 중입니다.`
      );
      return true;
    } catch (err) {
      try {
        await this.port.close();
      } catch {
        // ignore
      }
      try {
        await sleep(100);
        await this.port.open({ baudRate: 115200 });
        this.startReadLoop();
      } catch {
        // ignore
      }
      this.setStatus('connected-no-bridge', err instanceof Error ? err.message : '업로드 실패');
      throw err;
    } finally {
      this.isFlashing = false;
    }
  }

  async disconnect() {
    this.isIntentionalDisconnect = true;
    try {
      navigator.serial?.removeEventListener?.('disconnect', this.handlePortDisconnect);
      await this.stopReadLoop();
      if (this.port) {
        try {
          await this.port.close();
        } catch {
          // ignore
        }
        this.port = null;
      }
      this.analogCache = {};
      this.lineListeners = [];
      this.setStatus('disconnected');
    } finally {
      this.isIntentionalDisconnect = false;
    }
  }
}
