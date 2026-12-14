export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiCallbacks {
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
  onSustain: (on: boolean) => void;
  onPitchBend: (value14Bit: number) => void;
  onCC11: (value7Bit: number) => void;
  onAllNotesOff: () => void;
  onDevicesChanged: (devices: MidiDeviceInfo[], selectedId: string) => void;
  onActivity: () => void;
}

export class WebMidiManager {
  private access: MIDIAccess | null = null;
  private selectedDeviceId = 'all';
  private callbacks: MidiCallbacks;
  public supported: boolean;

  constructor(callbacks: MidiCallbacks) {
    this.callbacks = callbacks;
    this.supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public async connect(): Promise<boolean> {
    if (!this.supported) return false;
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => this.refreshInputs();
      this.refreshInputs();
      return true;
    } catch {
      return false;
    }
  }

  public selectDevice(deviceId: string): void {
    this.selectedDeviceId = deviceId;
    this.bindListeners();
  }

  public getSelectedDeviceId(): string {
    return this.selectedDeviceId;
  }

  private refreshInputs(): void {
    if (!this.access) return;
    const devices: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      devices.push({
        id: input.id,
        name: input.name || 'MIDI Device',
        manufacturer: input.manufacturer || '',
      });
    });

    if (this.selectedDeviceId !== 'all' && !devices.some((d) => d.id === this.selectedDeviceId)) {
      this.selectedDeviceId = 'all';
    }

    this.bindListeners();
    this.callbacks.onDevicesChanged(devices, this.selectedDeviceId);
  }

  private bindListeners(): void {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
      if (this.selectedDeviceId === 'all' || input.id === this.selectedDeviceId) {
        input.onmidimessage = (e) => this.handleMidiMessage(e);
      } else {
        input.onmidimessage = null;
      }
    });
  }

  private handleMidiMessage(event: MIDIMessageEvent): void {
    const data = event.data;
    if (!data || data.length < 2) return;

    const status = data[0] & 0xf0;
    const d1 = data[1];
    const d2 = data.length > 2 ? data[2] : 0;

    this.callbacks.onActivity();

    switch (status) {
      case 0x90: // Note On
        if (d2 > 0) {
          this.callbacks.onNoteOn(d1, d2);
        } else {
          this.callbacks.onNoteOff(d1);
        }
        break;
      case 0x80: // Note Off
        this.callbacks.onNoteOff(d1);
        break;
      case 0xb0: // Control Change
        if (d1 === 11) {
          this.callbacks.onCC11(d2);
        } else if (d1 === 64) {
          this.callbacks.onSustain(d2 >= 64);
        } else if (d1 === 120 || d1 === 123) {
          this.callbacks.onAllNotesOff();
        }
        break;
      case 0xe0: { // Pitch Bend (14-bit: LSB in d1, MSB in d2)
        const val14 = ((d2 & 0x7f) << 7) | (d1 & 0x7f);
        this.callbacks.onPitchBend(val14);
        break;
      }
      default:
        break;
    }
  }
}
