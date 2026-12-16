const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function flightControls(game, vehicle, live, engine, dt) {
  const pressed = (key) => live && game.keys.has(key);
  const pitch = Number(pressed('KeyW')) - Number(pressed('KeyS'));
  const roll = Number(pressed('KeyD')) - Number(pressed('KeyA'));
  const up = pressed('ShiftLeft') || pressed('ShiftRight');
  const down = pressed('KeyC') || pressed('ControlLeft') || pressed('ControlRight');
  const coll = Number(up) - Number(down);

  // Capture altitude only on explicit hover engagement. Disengaging leaves
  // the lever at the last position commanded by the controller.
  if (pitch || roll || coll || !engine || vehicle.onGround) vehicle.autoHover = false;
  if (vehicle.autoHover) vehicle.holdHeight ??= vehicle.y;
  else vehicle.holdHeight = null;

  game.heliYaw *= Math.exp(-dt * 6);
  const pedals = Number(pressed('KeyQ')) - Number(pressed('KeyE'));
  return {
    engine,
    assist: true,
    coll,
    climb: vehicle.autoHover ? clamp((vehicle.holdHeight - vehicle.y) * 0.8, -3, 3) : undefined,
    pitch,
    roll,
    yaw: clamp(game.heliYaw + pedals * 0.9, -1.2, 1.2),
  };
}
