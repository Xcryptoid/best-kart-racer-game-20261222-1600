// Keyboard + mouse input. Keys are tracked as a set; edge-triggered actions
// (item, pause, mute, confirm) are queued so a tap is never lost between frames.
// Holding the mouse steers toward the pointer as an alternative to arrow keys.
export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: null };
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
    };
    canvas.addEventListener('pointermove', (e) => { Object.assign(this.mouse, pos(e)); });
    canvas.addEventListener('pointerdown', (e) => {
      Object.assign(this.mouse, pos(e)); this.mouse.down = true;
      this.mouse.clicked = { ...pos(e) };
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }
  down(...ks) { return ks.some((k) => this.keys.has(k)); }
  hit(...ks) { return ks.some((k) => this.pressed.has(k)); }
  endFrame() { this.pressed.clear(); this.mouse.clicked = null; }
  drive() {
    return {
      throttle: this.down('arrowup', 'w') ? 1 : this.down('arrowdown', 's') ? -1 : 0,
      steer: (this.down('arrowleft', 'a') ? -1 : 0) + (this.down('arrowright', 'd') ? 1 : 0),
      drift: this.down('shift', ' '),
      item: this.hit('e', 'enter', 'x'),
    };
  }
}
