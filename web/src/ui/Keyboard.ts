// Interactive multi-octave piano keyboard supporting mouse/touch, QWERTY keys, and WebMIDI highlighting.

export interface KeyboardCallbacks {
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
}

const BLACK_NOTES = new Set([1, 3, 6, 8, 10]);

// QWERTY mapping relative to current base octave (C..E across two rows)
const QWERTY_MAP: Record<string, number> = {
  KeyZ: 0,
  KeyS: 1,
  KeyX: 2,
  KeyD: 3,
  KeyC: 4,
  KeyV: 5,
  KeyG: 6,
  KeyB: 7,
  KeyH: 8,
  KeyN: 9,
  KeyJ: 10,
  KeyM: 11,
  Comma: 12,
  KeyQ: 12,
  Digit2: 13,
  KeyW: 14,
  Digit3: 15,
  KeyE: 16,
  KeyR: 17,
  Digit5: 18,
  KeyT: 19,
  Digit6: 20,
  KeyY: 21,
  Digit7: 22,
  KeyU: 23,
  KeyI: 24,
  Digit9: 25,
  KeyO: 26,
  Digit0: 27,
  KeyP: 28,
};

export class PianoKeyboard {
  public readonly el: HTMLDivElement;
  private readonly keyEls = new Map<number, HTMLDivElement>();
  private readonly callbacks: KeyboardCallbacks;
  private readonly startNote: number;
  private readonly numKeys: number;
  private qwertyOctave = 3; // C3 = MIDI 48
  private activePointerNote: number | null = null;
  private activeQwertyNotes = new Map<string, number>();

  constructor(callbacks: KeyboardCallbacks, startNote = 36, numKeys = 61) {
    this.callbacks = callbacks;
    this.startNote = startNote;
    this.numKeys = numKeys;

    this.el = document.createElement('div');
    this.el.className = 'piano-keyboard';
    this.buildKeys();
    this.bindQwerty();
  }

  private buildKeys(): void {
    const whiteContainer = document.createElement('div');
    whiteContainer.className = 'piano-whites';

    const whiteNotes: number[] = [];
    for (let n = this.startNote; n < this.startNote + this.numKeys; n++) {
      if (!BLACK_NOTES.has(n % 12)) {
        whiteNotes.push(n);
      }
    }

    const whiteWidthPct = 100 / whiteNotes.length;

    whiteNotes.forEach((note) => {
      const key = document.createElement('div');
      key.className = 'piano-key white-key';
      key.dataset.note = String(note);
      if (note % 12 === 0) {
        const oct = Math.floor(note / 12) - 1;
        const lbl = document.createElement('span');
        lbl.className = 'key-label';
        lbl.textContent = `C${oct}`;
        key.appendChild(lbl);
      }
      this.bindKeyPointer(key, note);
      this.keyEls.set(note, key);
      whiteContainer.appendChild(key);
    });

    this.el.appendChild(whiteContainer);

    // Position black keys cleanly relative to white key indices
    let whiteIdx = 0;
    for (let n = this.startNote; n < this.startNote + this.numKeys; n++) {
      if (!BLACK_NOTES.has(n % 12)) {
        whiteIdx++;
      } else {
        const key = document.createElement('div');
        key.className = 'piano-key black-key';
        key.dataset.note = String(n);
        key.style.left = `${whiteIdx * whiteWidthPct - whiteWidthPct * 0.32}%`;
        key.style.width = `${whiteWidthPct * 0.64}%`;
        this.bindKeyPointer(key, n);
        this.keyEls.set(n, key);
        this.el.appendChild(key);
      }
    }
  }

  private bindKeyPointer(keyEl: HTMLDivElement, note: number): void {
    const calcVelocity = (e: PointerEvent): number => {
      const rect = keyEl.getBoundingClientRect();
      const relY = Math.max(0.15, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
      return Math.max(20, Math.min(127, Math.round(relY * 127)));
    };

    keyEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.activePointerNote = note;
      this.setKeyActive(note, true);
      this.callbacks.onNoteOn(note, calcVelocity(e));
    });

    keyEl.addEventListener('pointerenter', (e) => {
      if (e.buttons === 1 && this.activePointerNote !== null && this.activePointerNote !== note) {
        this.setKeyActive(this.activePointerNote, false);
        this.callbacks.onNoteOff(this.activePointerNote);
        this.activePointerNote = note;
        this.setKeyActive(note, true);
        this.callbacks.onNoteOn(note, calcVelocity(e));
      }
    });

    const releasePointer = () => {
      if (this.activePointerNote === note) {
        this.setKeyActive(note, false);
        this.callbacks.onNoteOff(note);
        this.activePointerNote = null;
      }
    };

    keyEl.addEventListener('pointerup', releasePointer);
    keyEl.addEventListener('pointercancel', releasePointer);
    window.addEventListener('pointerup', () => {
      if (this.activePointerNote !== null) {
        this.setKeyActive(this.activePointerNote, false);
        this.callbacks.onNoteOff(this.activePointerNote);
        this.activePointerNote = null;
      }
    });
  }

  private bindQwerty(): void {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Minus' || e.code === 'BracketLeft') {
        this.qwertyOctave = Math.max(1, this.qwertyOctave - 1);
        return;
      }
      if (e.code === 'Equal' || e.code === 'BracketRight') {
        this.qwertyOctave = Math.min(6, this.qwertyOctave + 1);
        return;
      }

      const semitone = QWERTY_MAP[e.code];
      if (semitone === undefined) return;
      if (this.activeQwertyNotes.has(e.code)) return;

      const note = (this.qwertyOctave + 1) * 12 + semitone;
      this.activeQwertyNotes.set(e.code, note);
      this.setKeyActive(note, true);
      this.callbacks.onNoteOn(note, 100);
    });

    window.addEventListener('keyup', (e) => {
      const note = this.activeQwertyNotes.get(e.code);
      if (note === undefined) return;
      this.activeQwertyNotes.delete(e.code);
      this.setKeyActive(note, false);
      this.callbacks.onNoteOff(note);
    });
  }

  public setKeyActive(note: number, active: boolean): void {
    const el = this.keyEls.get(note);
    if (el) {
      el.classList.toggle('is-active', active);
    }
  }

  public clearAllActive(): void {
    this.keyEls.forEach((el) => el.classList.remove('is-active'));
  }
}
