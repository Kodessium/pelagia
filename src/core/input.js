// Keyboard, mouse (pointer lock), gamepad and touch, merged into one state object.
export class Input {
  constructor(el) {
    this.el = el; this.k = new Set(); this.hit = new Set(); this.mx = this.my = 0; this.wheel = 0; this.bite = false; this.enabled = false; this.sens = 1; this.touch = { x: 0, y: 0, id: null, lx: 0, ly: 0 }; const on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(window, 'keydown', e => { if (e.target.closest?.('input,select,textarea')) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.enabled) e.preventDefault(); if (!e.repeat) this.hit.add(e.code); this.k.add(e.code); }); on(window, 'keyup', e => this.k.delete(e.code)); on(window, 'blur', () => { this.k.clear(); this.drag = false; });
    on(el, 'mousedown', e => { if (!this.enabled) return; if (e.button === 0) { if (document.pointerLockElement !== el && !this.noLock) { const p = el.requestPointerLock?.(); p?.catch?.(() => { this.noLock = true; }); this.drag = true; } else { this.hit.add('Bite'); this.drag = true; } } if (e.button === 2) this.k.add('Aim'); }); on(window, 'mouseup', e => { if (e.button === 0) this.drag = false; if (e.button === 2) this.k.delete('Aim'); }); on(el, 'contextmenu', e => e.preventDefault());
    on(document, 'mousemove', e => { if (this.enabled && (document.pointerLockElement === el || (this.noLock && this.drag))) { this.mx += e.movementX; this.my += e.movementY; } }); on(el, 'wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    on(el, 'touchstart', e => { for (const t of e.changedTouches) if (t.clientX > innerWidth * .4) Object.assign(this.touch, { id: t.identifier, lx: t.clientX, ly: t.clientY }); }, { passive: true }); on(el, 'touchmove', e => { for (const t of e.changedTouches) if (t.identifier === this.touch.id) { this.mx += (t.clientX - this.touch.lx) * 2; this.my += (t.clientY - this.touch.ly) * 2; this.touch.lx = t.clientX; this.touch.ly = t.clientY; } }, { passive: true });
  }
  get locked() { return document.pointerLockElement === this.el || (this.noLock && this.drag); }
  down(...c) { return c.some(x => this.k.has(x)); }
  pressed(...c) { return c.some(x => this.hit.has(x)); }
  read() {
    const o = { yaw: this.mx * .0021 * this.sens, pitch: this.my * .0021 * this.sens, fwd: +this.down('KeyW', 'ArrowUp') - +this.down('KeyS', 'ArrowDown'), side: +this.down('KeyD', 'ArrowRight') - +this.down('KeyA', 'ArrowLeft'), rise: +this.down('Space') - +this.down('ControlLeft', 'KeyC'), sprint: this.down('ShiftLeft', 'ShiftRight', 'Sprint') || (!this.aims && this.down('Aim')) /* a diver's right button raises the camera */, aim: !!this.aims && this.down('Aim'), bite: this.pressed('Bite', this.aims ? 'Bite' : 'KeyE'), sense: this.down('KeyF'), wheel: this.wheel }; this.mx = this.my = this.wheel = 0;
    const g = navigator.getGamepads?.()[0]; if (g) { const dz = v => Math.abs(v) < .14 ? 0 : v, b = g.buttons; o.side += dz(g.axes[0]); o.fwd += -dz(g.axes[1]); o.yaw += dz(g.axes[2]) * .045; o.pitch += dz(g.axes[3]) * .035; o.sprint ||= b[7]?.pressed || b[10]?.pressed; if (this.aims) o.aim ||= b[6]?.pressed; if (this.aims && b[4]?.pressed && !this.gf) this.hit.add('KeyF'); this.gf = b[4]?.pressed; o.bite ||= b[0]?.pressed && !this.gb; this.gb = b[0]?.pressed; o.sense ||= b[4]?.pressed; o.rise += +(b[3]?.pressed ?? 0) - +(b[1]?.pressed ?? 0); if (b[8]?.pressed && !this.gv) this.hit.add('KeyV'); this.gv = b[8]?.pressed; if (b[2]?.pressed && !this.gq) this.hit.add('KeyQ'); this.gq = b[2]?.pressed; }
    return o;
  }
  end() { this.hit.clear(); }
}
