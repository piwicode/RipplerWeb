import {
  formatParamValue,
  normToValue,
  PARAM_BY_KEY,
  valueToNorm,
  type ParamDef,
} from '../audio/params';

export interface KnobOptions {
  param: ParamDef;
  label?: string;
  getValue: (key: string) => number;
  onChange: (key: string, value: number) => void;
  isVelMap: () => boolean;
}

const CX = 28;
const CY = 28;
const R = 22;
const START_ANGLE = 135; // degrees (bottom-left)
const SWEEP_ANGLE = 270; // degrees clockwise to bottom-right

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  if (Math.abs(endAngle - startAngle) < 0.1) return '';
  const a0 = Math.min(startAngle, endAngle);
  const a1 = Math.max(startAngle, endAngle);
  const start = polarToCartesian(cx, cy, r, a0);
  const end = polarToCartesian(cx, cy, r, a1);
  const largeArc = a1 - a0 > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export class Knob {
  public readonly el: HTMLDivElement;
  private readonly trackPath: SVGPathElement;
  private readonly valuePath: SVGPathElement;
  private readonly velPath: SVGPathElement;
  private readonly pointerLine: SVGLineElement;
  private readonly labelEl: HTMLDivElement;
  private readonly valueEl: HTMLDivElement;
  private readonly opts: KnobOptions;
  private disabled = false;

  constructor(opts: KnobOptions) {
    this.opts = opts;

    this.el = document.createElement('div');
    this.el.className = 'knob-wrap';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 56 56');
    svg.setAttribute('class', 'knob-svg');

    // Outer track arc
    this.trackPath = document.createElementNS(svgNS, 'path');
    this.trackPath.setAttribute('class', 'knob-track');
    this.trackPath.setAttribute('d', describeArc(CX, CY, R, START_ANGLE, START_ANGLE + SWEEP_ANGLE));
    svg.appendChild(this.trackPath);

    // Active value arc
    this.valuePath = document.createElementNS(svgNS, 'path');
    this.valuePath.setAttribute('class', 'knob-arc');
    svg.appendChild(this.valuePath);

    // Velocity modulation arc (outer ring)
    this.velPath = document.createElementNS(svgNS, 'path');
    this.velPath.setAttribute('class', 'knob-vel-arc');
    svg.appendChild(this.velPath);

    // Knob body
    const body = document.createElementNS(svgNS, 'circle');
    body.setAttribute('cx', String(CX));
    body.setAttribute('cy', String(CY));
    body.setAttribute('r', '17');
    body.setAttribute('class', 'knob-body');
    svg.appendChild(body);

    // Indicator pointer
    this.pointerLine = document.createElementNS(svgNS, 'line');
    this.pointerLine.setAttribute('class', 'knob-pointer');
    svg.appendChild(this.pointerLine);

    this.el.appendChild(svg);

    this.labelEl = document.createElement('div');
    this.labelEl.className = 'knob-label';
    this.labelEl.textContent = opts.label ?? opts.param.label;
    this.el.appendChild(this.labelEl);

    this.valueEl = document.createElement('div');
    this.valueEl.className = 'knob-value';
    this.el.appendChild(this.valueEl);

    this.bindEvents(svg);
    this.render();
  }

  public setLabel(label: string): void {
    this.labelEl.textContent = label;
  }

  public setDisabled(disabled: boolean): void {
    this.disabled = disabled;
    this.el.classList.toggle('is-disabled', disabled);
  }

  private activeParam(): ParamDef {
    if (this.opts.isVelMap() && this.opts.param.velKey) {
      const vp = PARAM_BY_KEY.get(this.opts.param.velKey);
      if (vp) return vp;
    }
    return this.opts.param;
  }

  private bindEvents(svg: SVGSVGElement): void {
    let dragging = false;
    let startY = 0;
    let startNorm = 0;

    svg.addEventListener('pointerdown', (e) => {
      if (this.disabled) return;
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      dragging = true;
      startY = e.clientY;
      const p = this.activeParam();
      startNorm = valueToNorm(p, this.opts.getValue(p.key));
      this.el.classList.add('is-dragging');
    });

    svg.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const p = this.activeParam();
      const sensitivity = e.shiftKey ? 450 : 150;
      const delta = (startY - e.clientY) / sensitivity;
      const nextNorm = Math.max(0, Math.min(1, startNorm + delta));
      const nextVal = normToValue(p, nextNorm);
      this.opts.onChange(p.key, nextVal);
      this.render();
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      this.el.classList.remove('is-dragging');
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    svg.addEventListener('dblclick', () => {
      if (this.disabled) return;
      const p = this.activeParam();
      this.opts.onChange(p.key, p.defaultValue);
      this.render();
    });

    svg.addEventListener(
      'wheel',
      (e) => {
        if (this.disabled) return;
        e.preventDefault();
        const p = this.activeParam();
        const curNorm = valueToNorm(p, this.opts.getValue(p.key));
        const step = e.shiftKey ? 0.005 : 0.025;
        const nextNorm = Math.max(0, Math.min(1, curNorm + (e.deltaY < 0 ? step : -step)));
        const nextVal = normToValue(p, nextNorm);
        this.opts.onChange(p.key, nextVal);
        this.render();
      },
      { passive: false }
    );
  }

  public render(): void {
    const baseDef = this.opts.param;
    const baseVal = this.opts.getValue(baseDef.key);
    const baseNorm = valueToNorm(baseDef, baseVal);
    const velMapActive = this.opts.isVelMap() && Boolean(baseDef.velKey);

    this.el.classList.toggle('is-vel-mode', velMapActive);
    this.el.classList.toggle('has-vel', Boolean(baseDef.velKey));

    // Main value arc
    const angle = START_ANGLE + baseNorm * SWEEP_ANGLE;
    if (baseDef.bipolar) {
      const midAngle = START_ANGLE + SWEEP_ANGLE * 0.5;
      this.valuePath.setAttribute('d', describeArc(CX, CY, R, midAngle, angle));
    } else {
      this.valuePath.setAttribute('d', describeArc(CX, CY, R, START_ANGLE, angle));
    }

    // Velocity arc (shown whenever vel mod != 0, or in Vel Map mode)
    if (baseDef.velKey) {
      const velVal = this.opts.getValue(baseDef.velKey);
      if (Math.abs(velVal) > 0.005) {
        const velEndNorm = Math.max(0, Math.min(1, baseNorm + velVal * 0.5));
        const velAngle = START_ANGLE + velEndNorm * SWEEP_ANGLE;
        this.velPath.setAttribute('d', describeArc(CX, CY, R + 3.2, angle, velAngle));
      } else {
        this.velPath.setAttribute('d', '');
      }
    } else {
      this.velPath.setAttribute('d', '');
    }

    // Pointer indicator
    const activeP = this.activeParam();
    const activeVal = this.opts.getValue(activeP.key);
    const pointerAngle = START_ANGLE + valueToNorm(activeP, activeVal) * SWEEP_ANGLE;
    const pInner = polarToCartesian(CX, CY, 6, pointerAngle);
    const pOuter = polarToCartesian(CX, CY, 14, pointerAngle);
    this.pointerLine.setAttribute('x1', pInner.x.toFixed(2));
    this.pointerLine.setAttribute('y1', pInner.y.toFixed(2));
    this.pointerLine.setAttribute('x2', pOuter.x.toFixed(2));
    this.pointerLine.setAttribute('y2', pOuter.y.toFixed(2));

    this.valueEl.textContent = formatParamValue(activeP, activeVal);
  }
}
