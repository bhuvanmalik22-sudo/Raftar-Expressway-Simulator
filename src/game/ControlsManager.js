/**
 * Manages Keyboard + 3 Switchable On-Screen / Sensor Control Modes:
 * 1. 'arrows': Left / Right touch & mouse buttons
 * 2. 'wheel': Interactive rotatable on-screen steering wheel
 * 3. 'tilt': DeviceOrientationEvent gyroscope steering with sensitivity & desktop fallback
 */
export class ControlsManager {
  constructor({ saveState, onNitroTap, onDriftDoubleTap, onCameraCycle, onPause, onSunroofToggle, onHorn, onLightsCycle, onShiftUp, onShiftDown }) {
    this.saveState = saveState;
    this.onNitroTap = onNitroTap;
    this.onDriftDoubleTap = onDriftDoubleTap;
    this.onCameraCycle = onCameraCycle;
    this.onPause = onPause;
    this.onSunroofToggle = onSunroofToggle;
    this.onHorn = onHorn;
    this.onLightsCycle = onLightsCycle;
    this.onShiftUp = onShiftUp;
    this.onShiftDown = onShiftDown;

    this.active = false;
    this.keys = {};
    this.touchGas = false;
    this.touchDrift = false;
    this.touchLeft = false;
    this.touchRight = false;

    this.wheelAngle = 0; // -1..1
    this.wheelDragging = false;
    this.wheelCenter = { x: 0, y: 0 };

    this.tiltRawDeg = 0;
    this.tiltEnabled = false;
    this.desktopTiltSteer = 0;
    this.lastDriftTapTime = 0;

    this.els = {};
    this.bindKeyboard();
  }

  mountDOM(els) {
    this.els = els;

    // Arrow buttons
    this.bindHoldBtn(els.btnLeft, (v) => { this.touchLeft = v; });
    this.bindHoldBtn(els.btnRight, (v) => { this.touchRight = v; });

    // Gas / Drift / Nitro action buttons
    this.bindHoldBtn(els.btnGas, (v) => { this.touchGas = v; });
    this.bindHoldBtn(els.btnDrift, (v) => {
      if (v && !this.touchDrift) this.checkDriftDoubleTap();
      this.touchDrift = v;
    });

    els.btnNitro?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.active) this.onNitroTap?.();
    });

    // Interactive Steering Wheel
    const wheelEl = els.wheelWrap;
    if (wheelEl) {
      const updateWheelFromPtr = (clientX, clientY) => {
        const rect = wheelEl.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const dx = clientX - cx;
        const dy = clientY - cy;
        let angle = Math.atan2(dx, -dy); // 0 at top, positive right, negative left
        angle = Math.max(-1.35, Math.min(1.35, angle));
        // Physics steer: +1 = left, -1 = right
        this.wheelAngle = -angle / 1.35;
        if (els.wheelGraphic) {
          els.wheelGraphic.style.transform = `rotate(${(angle * 180) / Math.PI}deg)`;
        }
      };

      wheelEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.wheelDragging = true;
        wheelEl.setPointerCapture?.(e.pointerId);
        updateWheelFromPtr(e.clientX, e.clientY);
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.wheelDragging) return;
        updateWheelFromPtr(e.clientX, e.clientY);
      });
      window.addEventListener('pointerup', () => {
        if (!this.wheelDragging) return;
        this.wheelDragging = false;
        this.wheelAngle = 0;
        if (els.wheelGraphic) {
          els.wheelGraphic.style.transform = 'rotate(0deg)';
        }
      });
    }

    // Tilt permission & fallback slider
    els.btnEnableTilt?.addEventListener('click', () => this.requestTiltPermission());
    els.tiltFallbackSlider?.addEventListener('input', (e) => {
      this.desktopTiltSteer = -parseFloat(e.target.value || '0');
    });
    els.tiltFallbackSlider?.addEventListener('pointerup', () => {
      this.desktopTiltSteer = 0;
      if (els.tiltFallbackSlider) els.tiltFallbackSlider.value = '0';
    });

    window.addEventListener('deviceorientation', (e) => {
      if (typeof e.gamma === 'number') {
        this.tiltEnabled = true;
        // Portrait gamma (-45..45) or landscape beta fallback
        const landscape = window.innerWidth > window.innerHeight;
        const raw = landscape && typeof e.beta === 'number' ? e.beta : e.gamma;
        this.tiltRawDeg = raw || 0;
      }
    });

    this.syncModeVisibility();
  }

  async requestTiltPermission() {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res === 'granted') {
          this.tiltEnabled = true;
          this.els.btnEnableTilt?.classList.add('hidden');
        }
      } catch {
        // User denied or unsupported
      }
    } else {
      this.tiltEnabled = true;
      this.els.btnEnableTilt?.classList.add('hidden');
    }
  }

  bindHoldBtn(btn, setter) {
    if (!btn) return;
    const activePointers = new Set();

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      btn.setPointerCapture?.(e.pointerId);
      setter(true);
      btn.classList.add('pressed');
    });

    const release = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        setter(false);
        btn.classList.remove('pressed');
      }
    };

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const code = e.code;

      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        this.onPause?.();
        return;
      }
      if (code === 'KeyC' && !e.repeat) {
        this.onCameraCycle?.();
      }
      if (code === 'KeyO' && !e.repeat) {
        this.onSunroofToggle?.();
      }
      if (code === 'KeyH' && !e.repeat) {
        this.onHorn?.();
      }
      if (code === 'KeyL' && !e.repeat) {
        this.onLightsCycle?.();
      }
      if (code === 'KeyE' && !e.repeat) {
        this.onShiftUp?.();
      }
      if (code === 'KeyQ' && !e.repeat) {
        this.onShiftDown?.();
      }
      if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.onNitroTap?.();
      }
      if ((code === 'KeyS' || code === 'ArrowDown') && !e.repeat) {
        this.checkDriftDoubleTap();
      }
      this.keys[code] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  checkDriftDoubleTap() {
    const now = performance.now();
    if (now - this.lastDriftTapTime < 320) {
      this.onDriftDoubleTap?.(this.getSteer());
      this.lastDriftTapTime = 0;
    } else {
      this.lastDriftTapTime = now;
    }
  }

  syncModeVisibility() {
    const mode = this.saveState.state.settings.controlMode || 'arrows';
    this.els.arrowsZone?.classList.toggle('hidden', mode !== 'arrows');
    this.els.wheelZone?.classList.toggle('hidden', mode !== 'wheel');
    this.els.tiltZone?.classList.toggle('hidden', mode !== 'tilt');
    if (this.els.btnEnableTilt) {
      const needsPrompt =
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function' &&
        !this.tiltEnabled;
      this.els.btnEnableTilt.classList.toggle('hidden', !needsPrompt);
    }
  }

  setActive(active) {
    this.active = active;
    if (!active) {
      this.keys = {};
      this.touchGas = false;
      this.touchDrift = false;
      this.touchLeft = false;
      this.touchRight = false;
      this.wheelAngle = 0;
    }
    this.syncModeVisibility();
  }

  getSteer() {
    // Keyboard always works alongside touch/tilt
    let kbSteer = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) kbSteer += 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) kbSteer -= 1;
    if (kbSteer !== 0) return kbSteer;

    const mode = this.saveState.state.settings.controlMode || 'arrows';
    if (mode === 'arrows') {
      let s = 0;
      if (this.touchLeft) s += 1;
      if (this.touchRight) s -= 1;
      return s;
    }
    if (mode === 'wheel') {
      return this.wheelAngle;
    }
    if (mode === 'tilt') {
      if (this.desktopTiltSteer !== 0) return this.desktopTiltSteer;
      const sens = this.saveState.state.settings.tiltSensitivity || 1.35;
      const deadzone = 2.5;
      const deg = Math.abs(this.tiltRawDeg) < deadzone ? 0 : this.tiltRawDeg;
      const norm = Math.max(-1, Math.min(1, -(deg / 28) * sens));
      if (this.els.tiltBarIndicator) {
        this.els.tiltBarIndicator.style.left = `${50 - norm * 42}%`;
      }
      return norm;
    }
    return 0;
  }

  getInput() {
    const autoAccel = this.saveState.state.settings.autoAccel;
    const kbGas = Boolean(this.keys['KeyW'] || this.keys['ArrowUp']);
    const kbBrake = Boolean(this.keys['KeyS'] || this.keys['ArrowDown']);
    const manualGas = kbGas || this.touchGas;
    const manualBrake = kbBrake || this.touchDrift;

    // Sync glowing pedal state with keyboard + touch input
    this.els.btnGas?.classList.toggle('pressed', manualGas);
    this.els.btnDrift?.classList.toggle('pressed', manualBrake);

    return {
      throttle: manualGas ? 1 : autoAccel && !manualBrake ? 1 : 0,
      steer: this.getSteer(),
      drift: manualBrake,
    };
  }
}
