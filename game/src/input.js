// Keyboard and mouse input. Keys are buffered so a held direction keeps
// the explorer gliding cell to cell; a click on a neighbouring corridor
// (or on the overlay button) does the same job with the mouse.
export const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export class Input {
  constructor(canvas, handlers) {
    this.handlers = handlers;
    this.held = [];
    this.dashHeld = false;
    window.addEventListener('keydown', (ev) => this.onKeyDown(ev));
    window.addEventListener('keyup', (ev) => this.onKeyUp(ev));
    canvas.addEventListener('click', (ev) => this.onClick(canvas, ev));
  }

  onKeyDown(ev) {
    if (ev.code in KEY_DIRS) {
      ev.preventDefault();
      const dir = KEY_DIRS[ev.code];
      this.held = this.held.filter((d) => d !== dir);
      this.held.push(dir);
      this.handlers.onDirection(dir);
      return;
    }
    if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') this.dashHeld = true;
    if (ev.repeat) return;
    if (ev.code === 'Space') { ev.preventDefault(); this.handlers.onBreadcrumb(); }
    else if (ev.code === 'KeyX') this.handlers.onBreakWall();
    else if (ev.code === 'KeyR') this.handlers.onRestart();
    else if (ev.code === 'KeyP' || ev.code === 'Escape') this.handlers.onPause();
    else if (ev.code === 'KeyM') this.handlers.onMute();
    else if (ev.code === 'Enter') this.handlers.onConfirm();
  }

  onKeyUp(ev) {
    if (ev.code in KEY_DIRS) {
      const dir = KEY_DIRS[ev.code];
      this.held = this.held.filter((d) => d !== dir);
    }
    if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') this.dashHeld = false;
  }

  // The most recently pressed direction still held down, or null.
  currentDirection() {
    return this.held.length > 0 ? this.held[this.held.length - 1] : null;
  }

  onClick(canvas, ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((ev.clientY - rect.top) / rect.height) * canvas.height;
    this.handlers.onCanvasClick(x, y);
  }
}
