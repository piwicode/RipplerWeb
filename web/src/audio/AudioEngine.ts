import { PARAM_BY_KEY, ParamId, PARAMS } from './params';
import type { FactoryPreset } from '../generated/presets';

export interface MeterData {
  rms: number;
  activeVoices: number;
}

export interface EngineStatus {
  running: boolean;
  simd: boolean;
  sampleRate: number;
  error?: string;
}

// Runtime WebAssembly SIMD128 probe (minimal valid module returning v128 via i8x16.splat)
export function supportsWasmSimd(): boolean {
  try {
    const simdTest = new Uint8Array([
      0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
      0x03, 0x02, 0x01, 0x00,
      0x0a, 0x08, 0x01, 0x06, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x0b,
    ]);
    return WebAssembly.validate(simdTest);
  } catch {
    return false;
  }
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private initPromise: Promise<void> | null = null;
  private ready = false;
  private paramValues = new Float32Array(ParamId.COUNT);
  private polyphony = 8;

  public onMeter: ((data: MeterData) => void) | null = null;
  public onStatus: ((status: EngineStatus) => void) | null = null;

  constructor() {
    for (const p of PARAMS) {
      this.paramValues[p.id] = p.defaultValue;
    }
  }

  public isReady(): boolean {
    return this.ready && this.ctx !== null && this.ctx.state === 'running';
  }

  public getParam(id: ParamId): number {
    return this.paramValues[id];
  }

  public getParamValue(id: ParamId): number {
    return this.paramValues[id];
  }

  public getParamByKey(key: string): number {
    const def = PARAM_BY_KEY.get(key);
    return def ? this.paramValues[def.id] : 0;
  }

  public async ensureStarted(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (this.ready) {
      this.emitStatus();
      return;
    }
    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    await this.initPromise;
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.emitStatus();
  }

  private async initialize(): Promise<void> {
    if (!supportsWasmSimd()) {
      const msg = 'Your browser does not support WebAssembly SIMD128. Please use a modern Chrome, Firefox, Edge, or Safari.';
      this.onStatus?.({ running: false, simd: false, sampleRate: 0, error: msg });
      throw new Error(msg);
    }

    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;

    const base = import.meta.env.BASE_URL || '/';
    const [wasmResponse] = await Promise.all([
      fetch(`${base}wasm/ripplerx_simd.wasm`),
      ctx.audioWorklet.addModule(`${base}worklet/rippler-processor.js`),
    ]);

    if (!wasmResponse.ok) {
      throw new Error(`Failed to fetch ripplerx_simd.wasm (${wasmResponse.status})`);
    }
    const wasmBytes = await wasmResponse.arrayBuffer();
    const wasmModule = await WebAssembly.compile(wasmBytes);

    const node = new AudioWorkletNode(ctx, 'rippler-worklet-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: { wasmModule },
    });
    node.connect(ctx.destination);
    this.worklet = node;

    await new Promise<void>((resolve, reject) => {
      node.port.onmessage = (event) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'ready') {
          this.ready = true;
          // Sync current state into freshly started worklet
          this.syncAllParamsToWorklet();
          this.onStatus?.({
            running: ctx.state === 'running',
            simd: Boolean(msg.simd),
            sampleRate: msg.sampleRate || ctx.sampleRate,
          });
          resolve();
        } else if (msg.type === 'error') {
          this.onStatus?.({
            running: false,
            simd: false,
            sampleRate: ctx.sampleRate,
            error: msg.message,
          });
          reject(new Error(msg.message));
        } else if (msg.type === 'meter') {
          this.onMeter?.({ rms: msg.rms, activeVoices: msg.activeVoices });
        }
      };
    });
  }

  private emitStatus(): void {
    if (!this.ctx) return;
    this.onStatus?.({
      running: this.ready && this.ctx.state === 'running',
      simd: true,
      sampleRate: this.ctx.sampleRate,
    });
  }

  private syncAllParamsToWorklet(): void {
    if (!this.worklet) return;
    const flat: number[] = [];
    for (const p of PARAMS) {
      flat.push(p.id, this.paramValues[p.id]);
    }
    this.worklet.port.postMessage({ type: 'polyphony', voices: this.polyphony });
    this.worklet.port.postMessage({ type: 'preset', params: flat });
  }

  public setParam(id: ParamId, value: number): void {
    this.paramValues[id] = value;
    this.worklet?.port.postMessage({ type: 'param', id, value });
  }

  public setParamByKey(key: string, value: number): void {
    const def = PARAM_BY_KEY.get(key);
    if (!def) return;
    this.setParam(def.id, value);
  }

  public loadPreset(preset: FactoryPreset): void {
    const savedCC11Mode = this.paramValues[ParamId.CC11_MODE];
    const savedCC11Depth = this.paramValues[ParamId.CC11_DEPTH];

    for (const p of PARAMS) {
      this.paramValues[p.id] = p.defaultValue;
    }
    this.paramValues[ParamId.CC11_MODE] = savedCC11Mode;
    this.paramValues[ParamId.CC11_DEPTH] = savedCC11Depth;

    const flat: number[] = [];
    for (const [key, val] of Object.entries(preset.params)) {
      const def = PARAM_BY_KEY.get(key);
      if (def) {
        this.paramValues[def.id] = val;
        flat.push(def.id, val);
      }
    }
    flat.push(ParamId.CC11_MODE, savedCC11Mode, ParamId.CC11_DEPTH, savedCC11Depth);
    this.worklet?.port.postMessage({ type: 'preset', params: flat });
  }

  public setPolyphony(voices: number): void {
    this.polyphony = Math.max(1, Math.min(16, Math.round(voices)));
    this.worklet?.port.postMessage({ type: 'polyphony', voices: this.polyphony });
  }

  public getPolyphony(): number {
    return this.polyphony;
  }

  public noteOn(note: number, velocity: number): void {
    if (!this.ready) {
      void this.ensureStarted().then(() => {
        this.worklet?.port.postMessage({ type: 'note-on', note, velocity, offset: 0 });
      });
      return;
    }
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
    this.worklet?.port.postMessage({ type: 'note-on', note, velocity, offset: 0 });
  }

  public noteOff(note: number): void {
    this.worklet?.port.postMessage({ type: 'note-off', note, offset: 0 });
  }

  public sustain(on: boolean): void {
    this.worklet?.port.postMessage({ type: 'sustain', on, offset: 0 });
  }

  public pitchBend(value14Bit: number): void {
    this.worklet?.port.postMessage({ type: 'pitch-bend', value: value14Bit, offset: 0 });
  }

  public setCC11(value7Bit: number): void {
    const clamped = Math.max(0, Math.min(127, Math.round(value7Bit)));
    this.worklet?.port.postMessage({ type: 'cc11', value: clamped, offset: 0 });
  }

  public allNotesOff(): void {
    this.worklet?.port.postMessage({ type: 'all-notes-off' });
  }

  public async loadUserSampleFile(file: File): Promise<void> {
    await this.ensureStarted();
    if (!this.ctx || !this.worklet) return;
    const arrayBuffer = await file.arrayBuffer();
    const audioBuf = await this.ctx.decodeAudioData(arrayBuffer);
    const numChannels = audioBuf.numberOfChannels;
    const length = Math.min(audioBuf.length, Math.floor(audioBuf.sampleRate * 3));
    const mono = new Float32Array(length);
    for (let ch = 0; ch < numChannels; ch++) {
      const data = audioBuf.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += data[i] / numChannels;
      }
    }
    this.worklet.port.postMessage(
      { type: 'user-sample', samples: mono, sampleRate: audioBuf.sampleRate },
      [mono.buffer]
    );
    this.setParam(ParamId.MALLET_TYPE, 11); // kUserFile
  }
}
