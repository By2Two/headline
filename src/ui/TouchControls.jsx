import { useEffect, useRef, useState } from 'react';

// On-screen controls for phones and tablets: a floating stick on the left half of the screen,
// drag-to-look on the right half, and buttons for everything else. It drives the engine through
// the same key set and look function the keyboard and mouse use.

const STICK_RADIUS_PX = 56;
const STICK_DEADZONE = 0.28;
const LOOK_SPEED = 2.4;
const MOVE_KEYS = ['KeyW', 'KeyS', 'KeyA', 'KeyD'];

const press = (engine, code, down = true) =>
  engine.onKey({ code, repeat: false, preventDefault() {} }, down);
const tap = (engine, code) => {
  press(engine, code, true);
  press(engine, code, false);
};

export default function TouchControls({ engine }) {
  const root = useRef(null);
  const [stick, setStick] = useState(null);
  const [crouched, setCrouched] = useState(false);

  useEffect(() => {
    const element = root.current;
    let moveTouch = null;
    let lookTouch = null;
    const setMove = (deltaX, deltaY) => {
      const forward = -deltaY / STICK_RADIUS_PX;
      const right = deltaX / STICK_RADIUS_PX;
      const want = {
        KeyW: forward > STICK_DEADZONE,
        KeyS: forward < -STICK_DEADZONE,
        KeyD: right > STICK_DEADZONE,
        KeyA: right < -STICK_DEADZONE,
      };
      for (const code of MOVE_KEYS) {
        if (want[code]) {
          engine.keys.add(code);
        } else {
          engine.keys.delete(code);
        }
      }
    };
    const onStart = (event) => {
      for (const touch of event.changedTouches) {
        // Buttons handle their own touches.
        if (touch.target.closest('button')) {
          continue;
        }
        if (touch.clientX < window.innerWidth * 0.45 && !moveTouch) {
          moveTouch = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
          setStick({ x: touch.clientX, y: touch.clientY, dx: 0, dy: 0 });
        } else if (!lookTouch) {
          lookTouch = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
        }
      }
      event.preventDefault();
    };
    const onMove = (event) => {
      for (const touch of event.changedTouches) {
        if (moveTouch && touch.identifier === moveTouch.id) {
          let deltaX = touch.clientX - moveTouch.x;
          let deltaY = touch.clientY - moveTouch.y;
          const length = Math.hypot(deltaX, deltaY);
          if (length > STICK_RADIUS_PX) {
            deltaX *= STICK_RADIUS_PX / length;
            deltaY *= STICK_RADIUS_PX / length;
          }
          setMove(deltaX, deltaY);
          setStick({ x: moveTouch.x, y: moveTouch.y, dx: deltaX, dy: deltaY });
        } else if (lookTouch && touch.identifier === lookTouch.id) {
          engine.applyLook(
            (touch.clientX - lookTouch.x) * LOOK_SPEED,
            (touch.clientY - lookTouch.y) * LOOK_SPEED,
          );
          lookTouch.x = touch.clientX;
          lookTouch.y = touch.clientY;
        }
      }
      event.preventDefault();
    };
    const onEnd = (event) => {
      for (const touch of event.changedTouches) {
        if (moveTouch && touch.identifier === moveTouch.id) {
          moveTouch = null;
          setMove(0, 0);
          setStick(null);
        } else if (lookTouch && touch.identifier === lookTouch.id) {
          lookTouch = null;
        }
      }
    };
    const options = { passive: false };
    element.addEventListener('touchstart', onStart, options);
    element.addEventListener('touchmove', onMove, options);
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart, options);
      element.removeEventListener('touchmove', onMove, options);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
      for (const code of MOVE_KEYS) {
        engine.keys.delete(code);
      }
      engine.mouse.l = false;
    };
  }, [engine]);

  // The fire button also aims: dragging the thumb that is holding it turns the view.
  const fireTouch = useRef(null);
  const fire = {
    onTouchStart: (event) => {
      const touch = event.changedTouches[0];
      fireTouch.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
      engine.onMouse({ button: 0 }, true);
    },
    onTouchMove: (event) => {
      for (const touch of event.changedTouches) {
        const held = fireTouch.current;
        if (held && touch.identifier === held.id) {
          engine.applyLook(
            (touch.clientX - held.x) * LOOK_SPEED,
            (touch.clientY - held.y) * LOOK_SPEED,
          );
          held.x = touch.clientX;
          held.y = touch.clientY;
        }
      }
    },
    onTouchEnd: () => {
      fireTouch.current = null;
      engine.onMouse({ button: 0 }, false);
    },
  };
  const button = (label, className, onDown, onUp) => (
    <button
      type="button"
      className={`touch-btn tb-${className}`}
      onTouchStart={(event) => {
        event.stopPropagation();
        onDown();
      }}
      onTouchEnd={onUp}
    >
      {label}
    </button>
  );

  return (
    <div className="touch" ref={root}>
      {stick && (
        <div className="touch-stick" style={{ left: stick.x, top: stick.y }}>
          <i style={{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }} />
        </div>
      )}
      <button type="button" className="touch-btn tb-fire" {...fire}>
        Fire
      </button>
      {button('Aim', 'aim', () => {
        engine.onMouse({ button: 2 }, true);
        engine.onMouse({ button: 2 }, false);
      })}
      {button('Jump', 'jump', () => {
        engine.jumpPress = true;
      })}
      {button('Crouch', `crouch ${crouched ? 'on' : ''}`, () => {
        const next = !crouched;
        setCrouched(next);
        press(engine, 'ControlLeft', next);
      })}
      {button('Reload', 'reload', () => tap(engine, 'KeyR'))}
      {button('Swap', 'swap', () => tap(engine, 'KeyQ'))}
      {button('Nade', 'nade', () => tap(engine, 'Digit4'))}
      {button('Buy', 'buy', () => tap(engine, 'KeyB'))}
      {button(
        'Use',
        'use',
        () => press(engine, 'KeyE', true),
        () => press(engine, 'KeyE', false),
      )}
      {button('Menu', 'menu', () => engine.setTouchMode(false))}
    </div>
  );
}
