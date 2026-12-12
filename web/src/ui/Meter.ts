// 8-LED vertical RMS level meter matching RipplerX's right-column meter.

export class Meter {
  public readonly el: HTMLDivElement;
  private readonly leds: HTMLDivElement[] = [];
  private smoothed = 0;

  constructor(ledCount = 8) {
    this.el = document.createElement('div');
    this.el.className = 'rms-meter';
    for (let i = 0; i < ledCount; i++) {
      const led = document.createElement('div');
      led.className = 'rms-led';
      if (i === 0) led.classList.add('is-clip');
      this.leds.push(led);
      this.el.appendChild(led);
    }
  }

  public update(rms: number): void {
    // Fast attack, smooth release
    this.smoothed = rms > this.smoothed ? rms : this.smoothed * 0.78 + rms * 0.22;
    const db = this.smoothed > 1e-5 ? 20 * Math.log10(this.smoothed) : -60;
    // Map -48 dB .. 0 dB across the LEDs
    const norm = Math.max(0, Math.min(1, (db + 48) / 48));
    const litCount = Math.round(norm * this.leds.length);
    const total = this.leds.length;

    for (let i = 0; i < total; i++) {
      // index 0 is top LED (loudest), total-1 is bottom LED
      const lit = total - 1 - i < litCount;
      this.leds[i].classList.toggle('is-lit', lit);
    }
  }
}
