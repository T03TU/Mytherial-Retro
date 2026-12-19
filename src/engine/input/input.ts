/** Keyboard + mouse input with pointer lock. Browser-only. */

export type ActionName =
  | "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight" | "turnUp" | "turnDown"
  | "run" | "walk" | "jump" | "crouch" | "use" | "attack" | "spell" | "map"
  | "slot1" | "slot2" | "slot3" | "slot4" | "slot5" | "slotNext" | "slotPrev"
  | "pause" | "confirm" | "menuBack" | "save" | "load" | "menuUp" | "menuDown" | "menuLeft" | "menuRight";

/** Default bindings: Doom-style fast WASD + mouse, with arrow-key turn aliases. */
export const DEFAULT_BINDINGS: Record<ActionName, string[]> = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA"],
  right: ["KeyD"],
  turnLeft: ["ArrowLeft", "KeyQ"],
  turnRight: ["ArrowRight", "KeyR"],
  turnUp: ["PageUp"],
  turnDown: ["PageDown"],
  run: ["ShiftLeft", "ShiftRight"],
  walk: ["AltLeft", "AltRight"],
  jump: ["Space"],
  crouch: ["KeyC", "ControlLeft"],
  use: ["KeyE", "KeyF"],
  attack: ["Mouse0"],
  spell: ["Mouse2"],
  map: ["Tab"],
  slot1: ["Digit1"],
  slot2: ["Digit2"],
  slot3: ["Digit3"],
  slot4: ["Digit4"],
  slot5: ["Digit5"],
  slotNext: ["MouseWheelDown"],
  slotPrev: ["MouseWheelUp"],
  pause: ["Escape"],
  confirm: ["Enter", "NumpadEnter"],
  menuBack: ["Backspace"],
  save: ["F5"],
  load: ["F9"],
  menuUp: ["KeyW", "ArrowUp"],
  menuDown: ["KeyS", "ArrowDown"],
  menuLeft: ["KeyA", "ArrowLeft"],
  menuRight: ["KeyD", "ArrowRight"],
};

const GAME_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyR", "KeyE", "KeyF", "KeyC", "KeyM",
  "Space", "Tab", "ShiftLeft", "ShiftRight", "AltLeft", "AltRight", "ControlLeft",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5",
  "F5", "F9", "Backspace", "PageUp", "PageDown", "Enter", "NumpadEnter",
]);

export class Input {
  private down = new Set<string>();
  private pressedEdge = new Set<string>();
  private releasedEdge = new Set<string>();
  private mouseDown = new Set<number>();
  private mousePressedEdge = new Set<number>();
  /** Accumulated mouse movement since last endFrame (raw counts). */
  mouseDX = 0;
  mouseDY = 0;
  wheelDelta = 0;
  pointerLocked = false;
  /** True while the canvas has focus / window is focused. */
  focused = true;
  /** When false, key events are not preventDefault'ed (menus still work). */
  captureKeys = true;
  onPointerLockLost: (() => void) | null = null;
  onAnyGesture: (() => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
    canvas.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("mouseup", this.handleMouseUp);
    window.addEventListener("mousemove", this.handleMouseMove);
    window.addEventListener("wheel", this.handleWheel, { passive: false });
    window.addEventListener("contextmenu", this.handleContextMenu);
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    this.onAnyGesture?.();
    if (this.captureKeys && GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.down.add(e.code);
    this.pressedEdge.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
    this.releasedEdge.add(e.code);
  };

  private handleBlur = (): void => {
    this.down.clear();
    this.mouseDown.clear();
    this.focused = false;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.onAnyGesture?.();
    this.mouseDown.add(e.button);
    this.mousePressedEdge.add(e.button);
  };

  private handleMouseUp = (e: MouseEvent): void => {
    this.mouseDown.delete(e.button);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.captureKeys) e.preventDefault();
    this.wheelDelta += Math.sign(e.deltaY);
  };

  private handleContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    const was = this.pointerLocked;
    this.pointerLocked = locked;
    if (was && !locked) this.onPointerLockLost?.();
  };

  requestPointerLock(): void {
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {
      /* ignored */
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  /** True while any binding for the action is held. */
  isActionDown(action: ActionName, bindings: Record<ActionName, string[]> = DEFAULT_BINDINGS): boolean {
    for (const b of bindings[action]) {
      if (b.startsWith("Mouse")) {
        if (b === "MouseWheelDown" || b === "MouseWheelUp") continue;
        if (this.mouseDown.has(Number(b.slice(5)))) return true;
      } else if (this.down.has(b)) return true;
    }
    return false;
  }

  /** Raw code checks (menus etc.). */
  isDown(code: string): boolean {
    return this.down.has(code);
  }

  wasPressed(code: string): boolean {
    return this.pressedEdge.has(code);
  }

  wasReleased(code: string): boolean {
    return this.releasedEdge.has(code);
  }

  mouseWasPressed(button = 0): boolean {
    return this.mousePressedEdge.has(button);
  }

  anyKeyPressed(): boolean {
    return this.pressedEdge.size > 0 || this.mousePressedEdge.size > 0;
  }

  /** Edge-triggered action press, including wheel "buttons". */
  wasActionPressed(action: ActionName, bindings: Record<ActionName, string[]> = DEFAULT_BINDINGS): boolean {
    for (const b of bindings[action]) {
      if (b === "MouseWheelDown") {
        if (this.wheelDelta > 0) return true;
      } else if (b === "MouseWheelUp") {
        if (this.wheelDelta < 0) return true;
      } else if (b.startsWith("Mouse")) {
        if (this.mousePressedEdge.has(Number(b.slice(5)))) return true;
      } else if (this.pressedEdge.has(b)) return true;
    }
    return false;
  }

  /** Call at the end of each simulation/render frame. */
  endFrame(): void {
    this.pressedEdge.clear();
    this.releasedEdge.clear();
    this.mousePressedEdge.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelDelta = 0;
  }
}
