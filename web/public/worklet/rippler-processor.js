// AudioWorkletProcessor running ripplerx_simd.wasm directly with zero JS glue.

class RipplerWorkletProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.ready = false;
    this.exports = null;
    this.outL = null;
    this.outR = null;
    this.meterCounter = 0;
    this.pendingMessages = [];

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg || !msg.type) return;

      if (msg.type === 'init-wasm') {
        this.initWasm(msg.wasmModule, msg.wasmBytes);
        return;
      }

      if (!this.ready) {
        this.pendingMessages.push(msg);
        return;
      }

      this.handleMessage(msg);
    };

    const opts = options && options.processorOptions;
    if (opts && (opts.wasmModule || opts.wasmBytes)) {
      this.initWasm(opts.wasmModule, opts.wasmBytes);
    }
  }

  async initWasm(wasmModule, wasmBytes) {
    try {
      let instance;
      if (wasmModule instanceof WebAssembly.Module) {
        instance = await WebAssembly.instantiate(wasmModule, {});
      } else if (wasmBytes) {
        const res = await WebAssembly.instantiate(wasmBytes, {});
        instance = res.instance;
      } else {
        throw new Error('No WASM module or bytes provided to AudioWorklet');
      }

      const exp = instance.exports;
      if (typeof exp._initialize === 'function') {
        exp._initialize();
      }
      exp.rippler_init(sampleRate);

      const leftPtr = exp.rippler_get_output_left_ptr();
      const rightPtr = exp.rippler_get_output_right_ptr();
      this.exports = exp;
      this.outL = new Float32Array(exp.memory.buffer, leftPtr, 1024);
      this.outR = new Float32Array(exp.memory.buffer, rightPtr, 1024);
      this.ready = true;

      for (const m of this.pendingMessages) {
        this.handleMessage(m);
      }
      this.pendingMessages.length = 0;

      this.port.postMessage({
        type: 'ready',
        simd: exp.rippler_is_simd_enabled() === 1,
        sampleRate,
      });
    } catch (err) {
      this.port.postMessage({
        type: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  handleMessage(msg) {
    const exp = this.exports;
    if (!exp) return;

    switch (msg.type) {
      case 'param':
        exp.rippler_set_param(msg.id, msg.value);
        break;
      case 'preset':
        exp.rippler_all_notes_off();
        exp.rippler_reset_defaults();
        if (Array.isArray(msg.params)) {
          for (let i = 0; i < msg.params.length; i += 2) {
            exp.rippler_set_param(msg.params[i], msg.params[i + 1]);
          }
        }
        exp.rippler_reset_last_models();
        break;
      case 'polyphony':
        exp.rippler_set_polyphony(msg.voices);
        break;
      case 'note-on':
        exp.rippler_note_on(msg.note, msg.velocity, msg.offset || 0);
        break;
      case 'note-off':
        exp.rippler_note_off(msg.note, msg.offset || 0);
        break;
      case 'sustain':
        exp.rippler_sustain(msg.on ? 1 : 0, msg.offset || 0);
        break;
      case 'pitch-bend':
        exp.rippler_pitch_bend(msg.value, msg.offset || 0);
        break;
      case 'cc11':
        exp.rippler_cc11(msg.value, msg.offset || 0);
        break;
      case 'all-notes-off':
        exp.rippler_all_notes_off();
        break;
      case 'user-sample': {
        const samples = msg.samples;
        if (samples && samples.length > 0) {
          const ptr = exp.rippler_alloc_float_buffer(samples.length);
          if (ptr) {
            const view = new Float32Array(exp.memory.buffer, ptr, samples.length);
            view.set(samples);
            exp.rippler_load_user_sample(ptr, samples.length, msg.sampleRate || sampleRate);
            exp.rippler_free_float_buffer(ptr);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const chL = output[0];
    const chR = output.length > 1 ? output[1] : null;
    const frames = chL.length;

    if (!this.ready || !this.exports) {
      chL.fill(0);
      if (chR) chR.fill(0);
      return true;
    }

    const rms = this.exports.rippler_process(frames);
    chL.set(this.outL.subarray(0, frames));
    if (chR) {
      chR.set(this.outR.subarray(0, frames));
    }

    // Throttle meter updates to ~30 Hz (every 12 blocks at 48kHz/128)
    this.meterCounter++;
    if (this.meterCounter >= 12) {
      this.meterCounter = 0;
      this.port.postMessage({
        type: 'meter',
        rms,
        activeVoices: this.exports.rippler_get_active_voices(),
      });
    }

    return true;
  }
}

registerProcessor('rippler-worklet-processor', RipplerWorkletProcessor);
