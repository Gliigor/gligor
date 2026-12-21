// A short round of applause at the table. Each impact excites a low palm
// resonance and a brighter, broader slap as the fingers meet.
function resonance(rate: number, hz: number, bandwidth: number) {
  const decay = Math.exp(-Math.PI * bandwidth / rate);
  const feedback = 2 * decay * Math.cos(2 * Math.PI * Math.min(hz / rate, 0.45));
  let last = 0, previous = 0;
  return (pressureChange: number) => {
    const y = feedback * last - decay * decay * previous + (1 - decay) * pressureChange;
    previous = last;
    last = y;
    return y;
  };
}

export function renderHandClaps(rate: number, random = Math.random) {
  const length = Math.ceil(1.45 * rate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  function strike(at: number, pitch: number, level: number, pan: number) {
    const start = Math.round(at * rate);
    const palm = resonance(rate, 830 * pitch, 380);
    const slap = resonance(rate, 2050 * pitch, 1250);
    const edge = resonance(rate, 4200 * pitch, 2800);
    // The contacts land a few milliseconds apart. The high end dies away first.
    const fingers = Math.round((0.001 + random() * 0.002) * rate);
    const tips = fingers + Math.round((0.001 + random() * 0.003) * rate);
    const decay = Math.exp(-1 / (rate * (0.006 + random() * 0.004)));
    let pressure = 0, strength = 1;
    for (let i = 0; i < 0.07 * rate && start + i < length; i++) {
      if (i === fingers) strength += 0.55;
      if (i === tips) strength += 0.25;
      const hit = i === 0 || i === fingers || i === tips;
      const next = strength * (hit ? 1.8 : random() * 2 - 1);
      const delta = next - pressure;
      pressure = next;
      const sound = 1.6 * palm(delta) + slap(delta) + 0.4 * strength * edge(delta);
      left[start + i] += level * sound * (1 - pan);
      right[start + i] += level * sound * (1 + pan);
      strength *= decay;
    }
  }

  // A strong, immediate lead. Four quieter neighbours join a little later,
  // each keeping their own pace, pitch and seat in the stereo field.
  for (let person = 0; person < 5; person++) {
    const lead = person === 0;
    const pitch = 0.8 + random() * 0.45;
    const pan = lead ? 0 : (person % 2 ? 1 : -1) * (0.25 + random() * 0.35);
    const interval = lead ? 0.213 : 0.18 + random() * 0.09;
    let at = lead ? 0 : 0.04 + random() * 0.15;
    for (const accent of [1, 0.85, 0.95, 0.7, 0.36]) {
      const level = accent * (lead ? 1 : 0.35) * (0.85 + random() * 0.3);
      strike(at, pitch * (0.94 + random() * 0.12), level, pan);
      at += interval * (0.92 + random() * 0.16);
    }
  }

  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const scale = peak ? 0.9 / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }
  return [left, right] as const;
}
