// Pointer-lock mouse look plus button state. Yaw is applied instantly so looking feels smooth at any sim rate.
import { LookFilter, lookUp } from './look';

export class Mouse {
  yaw = 0;
  pitch = 0;
  sensitivity = 0.0022;
  /** Settings: mouse up looks down. */
  invertY = false;
  /** The view's field of view (°): a step of the mouse up turns the view as far as a step sideways. */
  fovDegrees = 60;
  locked = false;
  private readonly filter = new LookFilter();
  private buttons = new Set<number>();
  private pressedButtons = new Set<number>();

  constructor(element: HTMLElement) {
    element.addEventListener('click', () => {
      if (!this.locked && this.wantsLock()) void element.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === element;
      if (this.locked && !was) this.filter.restart();
      if (!this.locked) this.buttons.clear();
      if (was && !this.locked) this.onUnlock();
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.locked || !this.filter.accept(e.movementX, e.movementY)) return;
      this.yaw += e.movementX * this.sensitivity;
      this.pitch = lookUp(this.pitch, -e.movementY * this.sensitivity * (this.invertY ? -1 : 1), this.fovDegrees);
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      this.buttons.add(e.button);
      this.pressedButtons.add(e.button);
    });
    window.addEventListener('mouseup', (e) => this.buttons.delete(e.button));
    element.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Called when the pointer lock ends (the player pressed Escape, or we released it). */
  onUnlock: () => void = () => {};

  /** UI can veto grabbing the pointer (e.g. while a menu is open). */
  wantsLock: () => boolean = () => true;

  isDown(button: number): boolean {
    return this.buttons.has(button);
  }

  consume(button: number): boolean {
    if (!this.pressedButtons.has(button)) return false;
    this.pressedButtons.delete(button);
    return true;
  }

  release(): void {
    if (this.locked) document.exitPointerLock();
  }
}
