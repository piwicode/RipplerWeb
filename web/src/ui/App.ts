import { AudioEngine } from '../audio/AudioEngine';
import {
  COUPLE_MODES,
  MALLET_TYPE_OPTIONS,
  MODEL_NAMES,
  NOISE_FILTER_MODES,
  PARAM_BY_KEY,
  ParamId,
  PARTIAL_CHOICES,
} from '../audio/params';
import { FACTORY_PRESETS } from '../generated/presets';
import { WebMidiManager, type MidiDeviceInfo } from '../midi/WebMidiManager';
import { PianoKeyboard } from './Keyboard';
import { Knob } from './Knob';
import { Meter } from './Meter';

const RATIO_MODELS = new Set([1, 3, 4, 11]); // Beam, Membrane, Plate, Djembe
const TUBE_MODELS = new Set([7, 8]); // Open Tube, Closed Tube

export class RipplerApp {
  private readonly engine = new AudioEngine();
  private readonly midi: WebMidiManager;
  private readonly knobs = new Map<string, Knob>();
  private readonly meter = new Meter(8);
  private readonly keyboard: PianoKeyboard;

  private velMap = false;
  private darkTheme = true;

  // Dynamic UI refs
  private velMapBtn!: HTMLButtonElement;
  private themeBtn!: HTMLButtonElement;
  private audioBtn!: HTMLButtonElement;
  private statusText!: HTMLSpanElement;
  private midiSelect!: HTMLSelectElement;
  private midiLed!: HTMLSpanElement;
  private presetSelect!: HTMLSelectElement;
  private voicesSelect!: HTMLSelectElement;
  private noiseModeSelect!: HTMLSelectElement;
  private malletTypeSelect!: HTMLSelectElement;
  private malletFileInput!: HTMLInputElement;
  private malletImpulseGroup!: HTMLDivElement;
  private malletSampleGroup!: HTMLDivElement;

  private aOnBtn!: HTMLButtonElement;
  private aModelSelect!: HTMLSelectElement;
  private aPartialsSelect!: HTMLSelectElement;
  private aResBody!: HTMLDivElement;
  private aRatioWrap!: HTMLDivElement;
  private aRadiusWrap!: HTMLDivElement;

  private bOnBtn!: HTMLButtonElement;
  private bModelSelect!: HTMLSelectElement;
  private bPartialsSelect!: HTMLSelectElement;
  private bResBody!: HTMLDivElement;
  private bRatioWrap!: HTMLDivElement;
  private bRadiusWrap!: HTMLDivElement;

  private coupleSelect!: HTMLSelectElement;
  private abMixWrap!: HTMLDivElement;
  private abSplitWrap!: HTMLDivElement;
  private pitchABox!: HTMLDivElement;
  private pitchBBox!: HTMLDivElement;

  private stereoCheck!: HTMLInputElement;
  private reuseCheck!: HTMLInputElement;
  private fadeoutCheck!: HTMLInputElement;
  private bendRangeSelect!: HTMLSelectElement;

  private cc11ModeSelect!: HTMLSelectElement;
  private cc11DepthSlider!: HTMLInputElement;
  private cc11DepthVal!: HTMLSpanElement;
  private cc11MeterFill!: HTMLDivElement;
  private cc11ValLabel!: HTMLSpanElement;
  private cc11BarWrap!: HTMLDivElement;

  constructor(private readonly root: HTMLElement) {
    this.keyboard = new PianoKeyboard({
      onNoteOn: (note, vel) => this.engine.noteOn(note, vel),
      onNoteOff: (note) => this.engine.noteOff(note),
    });

    this.midi = new WebMidiManager({
      onNoteOn: (note, vel) => {
        this.keyboard.setKeyActive(note, true);
        this.engine.noteOn(note, vel);
      },
      onNoteOff: (note) => {
        this.keyboard.setKeyActive(note, false);
        this.engine.noteOff(note);
      },
      onSustain: (on) => this.engine.sustain(on),
      onPitchBend: (val14) => this.engine.pitchBend(val14),
      onCC11: (val7) => this.handleCC11(val7),
      onAllNotesOff: () => {
        this.keyboard.clearAllActive();
        this.engine.allNotesOff();
      },
      onDevicesChanged: (devices, selectedId) => this.updateMidiDevices(devices, selectedId),
      onActivity: () => this.flashMidiLed(),
    });

    this.engine.onMeter = (data) => {
      this.meter.update(data.rms);
    };

    this.engine.onStatus = (status) => {
      if (status.error) {
        this.statusText.textContent = status.error;
        this.statusText.classList.add('is-error');
        this.audioBtn.textContent = 'Audio Error';
      } else if (status.running) {
        this.statusText.textContent = `${status.simd ? 'WASM SIMD128' : 'WASM'} • ${(status.sampleRate / 1000).toFixed(1)} kHz`;
        this.statusText.classList.remove('is-error');
        this.audioBtn.textContent = 'Audio On';
        this.audioBtn.classList.add('is-running');
      }
    };

    this.render();
    this.syncUiFromEngine();
    void this.midi.connect();
  }

  private makeKnob(key: string, labelOverride?: string): Knob {
    const def = PARAM_BY_KEY.get(key);
    if (!def) throw new Error(`Unknown param key: ${key}`);
    const knob = new Knob({
      param: def,
      label: labelOverride,
      getValue: (k) => this.engine.getParamByKey(k),
      onChange: (k, val) => {
        this.engine.setParamByKey(k, val);
      },
      isVelMap: () => this.velMap,
    });
    this.knobs.set(key, knob);
    return knob;
  }

  private flashMidiLed(): void {
    this.midiLed.classList.add('is-active');
    window.setTimeout(() => this.midiLed.classList.remove('is-active'), 90);
  }

  private handleCC11(value7Bit: number): void {
    const v = Math.max(0, Math.min(127, Math.round(value7Bit)));
    this.engine.setCC11(v);
    this.cc11MeterFill.style.width = `${(v / 127) * 100}%`;
    this.cc11ValLabel.textContent = String(v);
  }

  private updateMidiDevices(devices: MidiDeviceInfo[], selectedId: string): void {
    this.midiSelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = devices.length > 0 ? `MIDI: All (${devices.length})` : 'MIDI: No devices';
    this.midiSelect.appendChild(allOpt);

    for (const d of devices) {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.name;
      this.midiSelect.appendChild(opt);
    }
    this.midiSelect.value = selectedId;
  }

  private createPitchBox(coarseKey: string, fineKey: string, label: string): HTMLDivElement {
    const box = document.createElement('div');
    box.className = 'pitch-box';
    box.title = `${label}: Drag vertically for semitones, Shift+drag for cents, double-click to reset`;

    let dragging = false;
    let startY = 0;
    let startVal = 0;

    const format = () => {
      const c = Math.round(this.engine.getParamByKey(coarseKey));
      const f = Math.round(this.engine.getParamByKey(fineKey));
      const total = c + f / 100;
      box.textContent = `${total >= 0 ? '' : ''}${total.toFixed(2)}`;
    };

    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      dragging = true;
      startY = e.clientY;
      startVal = e.shiftKey ? this.engine.getParamByKey(fineKey) : this.engine.getParamByKey(coarseKey);
    });

    box.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      if (e.shiftKey) {
        const next = Math.max(-99, Math.min(99, Math.round(startVal + dy)));
        this.engine.setParamByKey(fineKey, next);
      } else {
        const next = Math.max(-48, Math.min(48, Math.round(startVal + dy / 5)));
        this.engine.setParamByKey(coarseKey, next);
      }
      format();
    });

    const stop = () => {
      dragging = false;
    };
    box.addEventListener('pointerup', stop);
    box.addEventListener('pointercancel', stop);
    box.addEventListener('dblclick', () => {
      this.engine.setParamByKey(coarseKey, 0);
      this.engine.setParamByKey(fineKey, 0);
      format();
    });

    (box as HTMLDivElement & { refresh?: () => void }).refresh = format;
    format();
    return box;
  }

  private render(): void {
    this.root.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'synth-shell';

    // === TOP BAR ===
    const topBar = document.createElement('header');
    topBar.className = 'top-bar';

    const brand = document.createElement('div');
    brand.className = 'brand';
    brand.innerHTML = `<span class="brand-icon">〰</span><span class="brand-name">RIPPLERX</span><span class="brand-tag">WEB</span>`;

    const topControls = document.createElement('div');
    topControls.className = 'top-controls';

    this.themeBtn = document.createElement('button');
    this.themeBtn.className = 'icon-btn';
    this.themeBtn.title = 'Toggle Dark / Light Theme';
    this.themeBtn.textContent = '☀';
    this.themeBtn.onclick = () => {
      this.darkTheme = !this.darkTheme;
      document.documentElement.setAttribute('data-theme', this.darkTheme ? 'dark' : 'light');
      this.themeBtn.textContent = this.darkTheme ? '☀' : '☾';
    };

    this.audioBtn = document.createElement('button');
    this.audioBtn.className = 'pill-btn audio-btn';
    this.audioBtn.textContent = 'Start Audio';
    this.audioBtn.onclick = () => void this.engine.ensureStarted();

    this.velMapBtn = document.createElement('button');
    this.velMapBtn.className = 'pill-btn vel-btn';
    this.velMapBtn.textContent = 'Vel Map';
    this.velMapBtn.title = 'Toggle velocity modulation edit mode';
    this.velMapBtn.onclick = () => {
      this.velMap = !this.velMap;
      this.velMapBtn.classList.toggle('is-active', this.velMap);
      this.knobs.forEach((k) => k.render());
    };

    const voicesWrap = document.createElement('label');
    voicesWrap.className = 'inline-field';
    voicesWrap.innerHTML = `<span>Voices</span>`;
    this.voicesSelect = document.createElement('select');
    this.voicesSelect.className = 'select-ctrl compact';
    for (let v = 1; v <= 16; v++) {
      const opt = document.createElement('option');
      opt.value = String(v);
      opt.textContent = String(v);
      this.voicesSelect.appendChild(opt);
    }
    this.voicesSelect.value = '8';
    this.voicesSelect.onchange = () => {
      this.engine.setPolyphony(Number(this.voicesSelect.value));
    };
    voicesWrap.appendChild(this.voicesSelect);

    // WebMIDI selector
    const midiWrap = document.createElement('div');
    midiWrap.className = 'midi-wrap';
    this.midiLed = document.createElement('span');
    this.midiLed.className = 'midi-led';
    this.midiLed.title = 'MIDI Activity';
    this.midiSelect = document.createElement('select');
    this.midiSelect.className = 'select-ctrl midi-select';
    this.midiSelect.innerHTML = `<option value="all">${this.midi.supported ? 'MIDI: Scanning...' : 'MIDI: Unsupported'}</option>`;
    this.midiSelect.onchange = () => this.midi.selectDevice(this.midiSelect.value);
    midiWrap.append(this.midiLed, this.midiSelect);

    // Preset selector
    this.presetSelect = document.createElement('select');
    this.presetSelect.className = 'select-ctrl preset-select';
    FACTORY_PRESETS.forEach((p, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = p.name;
      this.presetSelect.appendChild(opt);
    });
    this.presetSelect.onchange = () => {
      const preset = FACTORY_PRESETS[Number(this.presetSelect.value)];
      if (preset) {
        this.engine.loadPreset(preset);
        this.syncUiFromEngine();
      }
    };

    // Settings popover
    const settingsDetails = document.createElement('details');
    settingsDetails.className = 'settings-menu';
    settingsDetails.innerHTML = `<summary class="icon-btn" title="Engine Settings">⚙</summary>`;
    const settingsPop = document.createElement('div');
    settingsPop.className = 'settings-popover';

    const makeToggle = (label: string, key: string): HTMLInputElement => {
      const lbl = document.createElement('label');
      lbl.className = 'setting-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.onchange = () => this.engine.setParamByKey(key, cb.checked ? 1 : 0);
      lbl.append(cb, document.createTextNode(label));
      settingsPop.appendChild(lbl);
      return cb;
    };

    this.stereoCheck = makeToggle('Stereoizer (Comb)', 'stereoizer');
    this.reuseCheck = makeToggle('Reuse Voices', 'reuse_voices');
    this.fadeoutCheck = makeToggle('Fadeout Repeats', 'fadeout_repeats');

    const bendRow = document.createElement('label');
    bendRow.className = 'setting-row';
    bendRow.innerHTML = `<span>Pitch Bend</span>`;
    this.bendRangeSelect = document.createElement('select');
    this.bendRangeSelect.className = 'select-ctrl compact';
    [1, 2, 3, 4, 5, 7, 12, 24].forEach((st) => {
      const o = document.createElement('option');
      o.value = String(st);
      o.textContent = `±${st} st`;
      this.bendRangeSelect.appendChild(o);
    });
    this.bendRangeSelect.onchange = () => this.engine.setParamByKey('bend_range', Number(this.bendRangeSelect.value));
    bendRow.appendChild(this.bendRangeSelect);
    settingsPop.appendChild(bendRow);

    const panicBtn = document.createElement('button');
    panicBtn.className = 'pill-btn panic-btn';
    panicBtn.textContent = 'All Notes Off (Panic)';
    panicBtn.onclick = () => {
      this.keyboard.clearAllActive();
      this.engine.allNotesOff();
    };
    settingsPop.appendChild(panicBtn);
    settingsDetails.appendChild(settingsPop);

    topControls.append(
      this.themeBtn,
      this.audioBtn,
      this.velMapBtn,
      voicesWrap,
      midiWrap,
      this.presetSelect,
      settingsDetails
    );
    topBar.append(brand, topControls);
    shell.appendChild(topBar);

    // === CC11 EXPRESSION BAR ===
    const cc11Bar = document.createElement('div');
    cc11Bar.className = 'cc11-bar';

    const cc11Title = document.createElement('span');
    cc11Title.className = 'cc11-title';
    cc11Title.textContent = 'CC 11';

    this.cc11ModeSelect = document.createElement('select');
    this.cc11ModeSelect.className = 'select-ctrl cc11-mode-select';
    [
      { value: 0, label: 'Off' },
      { value: 1, label: 'Exciter (Bow/Blow)' },
      { value: 2, label: 'Exciter + Filter' },
      { value: 3, label: 'Gain (Expression)' },
    ].forEach((m) => {
      const o = document.createElement('option');
      o.value = String(m.value);
      o.textContent = m.label;
      this.cc11ModeSelect.appendChild(o);
    });
    this.cc11ModeSelect.onchange = () => {
      this.engine.setParam(ParamId.CC11_MODE, Number(this.cc11ModeSelect.value));
      this.syncUiFromEngine();
    };

    this.cc11BarWrap = document.createElement('div');
    this.cc11BarWrap.className = 'cc11-meter-track';
    this.cc11BarWrap.title = 'Live MIDI CC 11 level (click or drag to test without a pedal/breath controller)';
    this.cc11MeterFill = document.createElement('div');
    this.cc11MeterFill.className = 'cc11-meter-fill';
    this.cc11ValLabel = document.createElement('span');
    this.cc11ValLabel.className = 'cc11-meter-val';
    this.cc11ValLabel.textContent = '0';
    this.cc11BarWrap.append(this.cc11MeterFill, this.cc11ValLabel);

    let draggingCC11 = false;
    const setCC11FromPointer = (e: PointerEvent) => {
      const rect = this.cc11BarWrap.getBoundingClientRect();
      const norm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      this.handleCC11(Math.round(norm * 127));
    };
    this.cc11BarWrap.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cc11BarWrap.setPointerCapture(e.pointerId);
      draggingCC11 = true;
      setCC11FromPointer(e);
    });
    this.cc11BarWrap.addEventListener('pointermove', (e) => {
      if (draggingCC11) setCC11FromPointer(e);
    });
    const endCC11Drag = () => {
      draggingCC11 = false;
    };
    this.cc11BarWrap.addEventListener('pointerup', endCC11Drag);
    this.cc11BarWrap.addEventListener('pointercancel', endCC11Drag);

    const depthWrap = document.createElement('label');
    depthWrap.className = 'cc11-depth-wrap';
    depthWrap.innerHTML = `<span>Depth</span>`;
    this.cc11DepthSlider = document.createElement('input');
    this.cc11DepthSlider.type = 'range';
    this.cc11DepthSlider.min = '0';
    this.cc11DepthSlider.max = '100';
    this.cc11DepthSlider.value = '75';
    this.cc11DepthSlider.className = 'cc11-depth-slider';
    this.cc11DepthVal = document.createElement('span');
    this.cc11DepthVal.className = 'cc11-depth-val';
    this.cc11DepthVal.textContent = '75%';
    this.cc11DepthSlider.oninput = () => {
      const pct = Number(this.cc11DepthSlider.value);
      this.cc11DepthVal.textContent = `${pct}%`;
      this.engine.setParam(ParamId.CC11_DEPTH, pct / 100);
    };
    depthWrap.append(this.cc11DepthSlider, this.cc11DepthVal);

    cc11Bar.append(cc11Title, this.cc11ModeSelect, this.cc11BarWrap, depthWrap);
    shell.appendChild(cc11Bar);

    // === MAIN SYNTH BODY (4 columns matching ripplerx-dark.png) ===
    const body = document.createElement('main');
    body.className = 'synth-body';

    // --- Column 1: NOISE + ADSR ---
    const colNoise = document.createElement('section');
    colNoise.className = 'panel-col col-noise';

    const noiseHdr = document.createElement('div');
    noiseHdr.className = 'section-hdr';
    noiseHdr.innerHTML = `<span>NOISE</span>`;
    this.noiseModeSelect = document.createElement('select');
    this.noiseModeSelect.className = 'select-ctrl compact';
    NOISE_FILTER_MODES.forEach((m, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = m;
      this.noiseModeSelect.appendChild(o);
    });
    this.noiseModeSelect.onchange = () => {
      this.engine.setParam(ParamId.NOISE_FILTER_MODE, Number(this.noiseModeSelect.value));
    };
    noiseHdr.appendChild(this.noiseModeSelect);

    const noiseGrid = document.createElement('div');
    noiseGrid.className = 'knob-grid cols-2';
    noiseGrid.append(
      this.makeKnob('noise_mix').el,
      this.makeKnob('noise_filter_freq').el,
      this.makeKnob('noise_res').el,
      this.makeKnob('noise_filter_q').el
    );

    const adsrHdr = document.createElement('div');
    adsrHdr.className = 'section-hdr sub-hdr';
    adsrHdr.innerHTML = `<span>ADSR</span>`;

    const adsrGrid = document.createElement('div');
    adsrGrid.className = 'knob-grid cols-2';
    adsrGrid.append(
      this.makeKnob('noise_att').el,
      this.makeKnob('noise_dec').el,
      this.makeKnob('noise_sus').el,
      this.makeKnob('noise_rel').el
    );

    const oscRow = document.createElement('div');
    oscRow.className = 'knob-row-center';
    oscRow.append(this.makeKnob('noise_osc', 'Osc Mix').el);

    colNoise.append(noiseHdr, noiseGrid, adsrHdr, adsrGrid, oscRow);

    // --- Column 2: MALLET ---
    const colMallet = document.createElement('section');
    colMallet.className = 'panel-col col-mallet';

    const malletHdr = document.createElement('div');
    malletHdr.className = 'section-hdr';
    malletHdr.innerHTML = `<span>MALLET</span>`;

    this.malletTypeSelect = document.createElement('select');
    this.malletTypeSelect.className = 'select-ctrl full-width';
    for (const opt of MALLET_TYPE_OPTIONS) {
      const o = document.createElement('option');
      o.value = String(opt.value);
      o.textContent = opt.label;
      this.malletTypeSelect.appendChild(o);
    }
    this.malletTypeSelect.onchange = () => {
      const val = Number(this.malletTypeSelect.value);
      if (val === 11) {
        this.malletFileInput.click();
      } else {
        this.engine.setParam(ParamId.MALLET_TYPE, val);
        this.updateMalletVisibility();
      }
    };

    this.malletFileInput = document.createElement('input');
    this.malletFileInput.type = 'file';
    this.malletFileInput.accept = 'audio/*';
    this.malletFileInput.style.display = 'none';
    this.malletFileInput.onchange = async () => {
      const file = this.malletFileInput.files?.[0];
      if (file) {
        await this.engine.loadUserSampleFile(file);
        this.updateMalletVisibility();
      }
    };

    const malletCommon = document.createElement('div');
    malletCommon.className = 'knob-col';
    malletCommon.append(this.makeKnob('mallet_mix').el, this.makeKnob('mallet_res').el);

    this.malletImpulseGroup = document.createElement('div');
    this.malletImpulseGroup.className = 'knob-col';
    this.malletImpulseGroup.append(this.makeKnob('mallet_stiff').el);

    this.malletSampleGroup = document.createElement('div');
    this.malletSampleGroup.className = 'knob-col';
    this.malletSampleGroup.append(
      this.makeKnob('mallet_pitch').el,
      this.makeKnob('mallet_filter').el,
      this.makeKnob('mallet_ktrack').el
    );

    colMallet.append(
      malletHdr,
      this.malletTypeSelect,
      this.malletFileInput,
      malletCommon,
      this.malletImpulseGroup,
      this.malletSampleGroup
    );

    // --- Column 3: RESONATORS A & B ---
    const colRes = document.createElement('section');
    colRes.className = 'panel-col col-resonators';

    const buildResonatorSection = (prefix: 'a' | 'b') => {
      const upper = prefix.toUpperCase();
      const wrap = document.createElement('div');
      wrap.className = 'res-section';

      const hdr = document.createElement('div');
      hdr.className = 'section-hdr res-hdr';
      const title = document.createElement('span');
      title.textContent = `${upper} RES`;

      const onBtn = document.createElement('button');
      onBtn.className = 'power-btn';
      onBtn.textContent = '⏻';
      onBtn.title = `Toggle Resonator ${upper}`;
      onBtn.onclick = () => {
        const cur = this.engine.getParamByKey(`${prefix}_on`) >= 0.5;
        this.engine.setParamByKey(`${prefix}_on`, cur ? 0 : 1);
        this.syncUiFromEngine();
      };

      const modelSelect = document.createElement('select');
      modelSelect.className = 'select-ctrl model-select';
      MODEL_NAMES.forEach((m, i) => {
        const o = document.createElement('option');
        o.value = String(i);
        o.textContent = m;
        modelSelect.appendChild(o);
      });
      modelSelect.onchange = () => {
        const m = Number(modelSelect.value);
        this.engine.setParamByKey(`${prefix}_model`, m);
        // Mirror RipplerX's default ratio reset on model change
        const defaultRatio = m === 1 ? 2.0 : m === 11 ? 1.0 : 0.78;
        this.engine.setParamByKey(`${prefix}_ratio`, defaultRatio);
        this.syncUiFromEngine();
      };

      const partialsSelect = document.createElement('select');
      partialsSelect.className = 'select-ctrl compact';
      for (const pc of PARTIAL_CHOICES) {
        const o = document.createElement('option');
        o.value = String(pc.value);
        o.textContent = pc.label;
        partialsSelect.appendChild(o);
      }
      partialsSelect.onchange = () => {
        this.engine.setParamByKey(`${prefix}_partials`, Number(partialsSelect.value));
      };

      hdr.append(title, onBtn, modelSelect, partialsSelect);

      const grid = document.createElement('div');
      grid.className = 'knob-grid cols-4';

      const ratioWrap = document.createElement('div');
      ratioWrap.className = 'slot-wrap';
      ratioWrap.append(this.makeKnob(`${prefix}_ratio`).el);

      const radiusWrap = document.createElement('div');
      radiusWrap.className = 'slot-wrap';
      radiusWrap.append(this.makeKnob(`${prefix}_radius`).el);

      const slot3 = document.createElement('div');
      slot3.className = 'context-slot';
      slot3.append(ratioWrap, radiusWrap);

      grid.append(
        this.makeKnob(`${prefix}_decay`).el,
        this.makeKnob(`${prefix}_damp`).el,
        this.makeKnob(`${prefix}_hit`).el,
        this.makeKnob(`${prefix}_rel`).el,
        this.makeKnob(`${prefix}_tone`).el,
        this.makeKnob(`${prefix}_inharm`).el,
        slot3,
        this.makeKnob(`${prefix}_cut`).el
      );

      wrap.append(hdr, grid);
      return { wrap, onBtn, modelSelect, partialsSelect, grid, ratioWrap, radiusWrap };
    };

    const resA = buildResonatorSection('a');
    this.aOnBtn = resA.onBtn;
    this.aModelSelect = resA.modelSelect;
    this.aPartialsSelect = resA.partialsSelect;
    this.aResBody = resA.grid;
    this.aRatioWrap = resA.ratioWrap;
    this.aRadiusWrap = resA.radiusWrap;

    const resB = buildResonatorSection('b');
    this.bOnBtn = resB.onBtn;
    this.bModelSelect = resB.modelSelect;
    this.bPartialsSelect = resB.partialsSelect;
    this.bResBody = resB.grid;
    this.bRatioWrap = resB.ratioWrap;
    this.bRadiusWrap = resB.radiusWrap;

    colRes.append(resA.wrap, resB.wrap);

    // --- Column 4: MASTER / COUPLING / PITCH / METER / GAIN ---
    const colMaster = document.createElement('section');
    colMaster.className = 'panel-col col-master';

    this.coupleSelect = document.createElement('select');
    this.coupleSelect.className = 'select-ctrl couple-select';
    COUPLE_MODES.forEach((m, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = m;
      this.coupleSelect.appendChild(o);
    });
    this.coupleSelect.onchange = () => {
      this.engine.setParam(ParamId.COUPLE, Number(this.coupleSelect.value));
      this.syncUiFromEngine();
    };

    this.abMixWrap = document.createElement('div');
    this.abMixWrap.append(this.makeKnob('ab_mix').el);
    this.abSplitWrap = document.createElement('div');
    this.abSplitWrap.append(this.makeKnob('ab_split').el);

    const pitchHdr = document.createElement('div');
    pitchHdr.className = 'pitch-hdr';
    pitchHdr.textContent = 'Pitch';

    this.pitchABox = this.createPitchBox('a_coarse', 'a_fine', 'Resonator A Pitch');
    this.pitchBBox = this.createPitchBox('b_coarse', 'b_fine', 'Resonator B Pitch');

    const pitchGroup = document.createElement('div');
    pitchGroup.className = 'pitch-group';
    pitchGroup.append(pitchHdr, this.pitchABox, this.pitchBBox);

    colMaster.append(
      this.coupleSelect,
      this.abMixWrap,
      this.abSplitWrap,
      pitchGroup,
      this.meter.el,
      this.makeKnob('gain').el
    );

    body.append(colNoise, colMallet, colRes, colMaster);
    shell.appendChild(body);

    // === KEYBOARD + FOOTER ===
    const kbWrap = document.createElement('footer');
    kbWrap.className = 'keyboard-footer';
    kbWrap.appendChild(this.keyboard.el);

    const statusBar = document.createElement('div');
    statusBar.className = 'status-bar';
    this.statusText = document.createElement('span');
    this.statusText.textContent = 'Click a key or "Start Audio" to initialize WASM SIMD128 AudioWorklet';
    const hint = document.createElement('span');
    hint.className = 'hint-text';
    hint.innerHTML =
      'QWERTY: Z–M / Q–P • [ / ] Octave • <a href="https://github.com/piwicode/RipplerWeb" target="_blank" rel="noopener">Source (GPL-3.0)</a>';
    statusBar.append(this.statusText, hint);
    kbWrap.appendChild(statusBar);

    shell.appendChild(kbWrap);
    this.root.appendChild(shell);
  }

  private updateMalletVisibility(): void {
    const mType = Math.round(this.engine.getParam(ParamId.MALLET_TYPE));
    const isImpulse = mType === 0;
    this.malletImpulseGroup.style.display = isImpulse ? '' : 'none';
    this.malletSampleGroup.style.display = isImpulse ? 'none' : '';
  }

  private syncUiFromEngine(): void {
    this.knobs.forEach((k) => k.render());

    this.noiseModeSelect.value = String(Math.round(this.engine.getParam(ParamId.NOISE_FILTER_MODE)));
    this.malletTypeSelect.value = String(Math.round(this.engine.getParam(ParamId.MALLET_TYPE)));
    this.updateMalletVisibility();

    const aOn = this.engine.getParam(ParamId.A_ON) >= 0.5;
    const bOn = this.engine.getParam(ParamId.B_ON) >= 0.5;
    const aModel = Math.round(this.engine.getParam(ParamId.A_MODEL));
    const bModel = Math.round(this.engine.getParam(ParamId.B_MODEL));

    this.aOnBtn.classList.toggle('is-on', aOn);
    this.aResBody.classList.toggle('is-dimmed', !aOn);
    this.aModelSelect.value = String(aModel);
    this.aPartialsSelect.value = String(Math.round(this.engine.getParam(ParamId.A_PARTIALS)));
    this.aPartialsSelect.disabled = TUBE_MODELS.has(aModel);
    this.aRatioWrap.style.display = RATIO_MODELS.has(aModel) ? '' : 'none';
    this.aRadiusWrap.style.display = TUBE_MODELS.has(aModel) ? '' : 'none';

    this.bOnBtn.classList.toggle('is-on', bOn);
    this.bResBody.classList.toggle('is-dimmed', !bOn);
    this.bModelSelect.value = String(bModel);
    this.bPartialsSelect.value = String(Math.round(this.engine.getParam(ParamId.B_PARTIALS)));
    this.bPartialsSelect.disabled = TUBE_MODELS.has(bModel);
    this.bRatioWrap.style.display = RATIO_MODELS.has(bModel) ? '' : 'none';
    this.bRadiusWrap.style.display = TUBE_MODELS.has(bModel) ? '' : 'none';

    const serial = this.engine.getParam(ParamId.COUPLE) >= 0.5;
    this.coupleSelect.value = serial ? '1' : '0';
    this.abMixWrap.style.display = serial ? 'none' : '';
    this.abSplitWrap.style.display = serial ? '' : 'none';
    this.knobs.get('ab_mix')?.setDisabled(!(aOn && bOn));
    this.knobs.get('ab_split')?.setDisabled(!(aOn && bOn));

    this.pitchABox.classList.toggle('is-on', aOn);
    this.pitchBBox.classList.toggle('is-on', bOn);
    (this.pitchABox as HTMLDivElement & { refresh?: () => void }).refresh?.();
    (this.pitchBBox as HTMLDivElement & { refresh?: () => void }).refresh?.();

    this.stereoCheck.checked = this.engine.getParam(ParamId.STEREOIZER) >= 0.5;
    this.reuseCheck.checked = this.engine.getParam(ParamId.REUSE_VOICES) >= 0.5;
    this.fadeoutCheck.checked = this.engine.getParam(ParamId.FADEOUT_REPEATS) >= 0.5;
    this.bendRangeSelect.value = String(Math.round(this.engine.getParam(ParamId.BEND_RANGE)));

    const cc11Mode = Math.round(this.engine.getParam(ParamId.CC11_MODE));
    const cc11DepthPct = Math.round(this.engine.getParam(ParamId.CC11_DEPTH) * 100);
    this.cc11ModeSelect.value = String(cc11Mode);
    this.cc11DepthSlider.value = String(cc11DepthPct);
    this.cc11DepthVal.textContent = `${cc11DepthPct}%`;
    this.cc11BarWrap.classList.toggle('is-active-mode', cc11Mode > 0);
  }
}
