const V = (() => {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const sub = (a, b) => add(a, mul(b, -1));
  const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  const east = a => unit(cross([0, 1, 0], a));
  const from = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];

  function sphere(a, b, t) {
    const theta = angle(a, b);
    if (theta < .00001) return a;
    const tangent = Math.PI - theta < .00001 ? east(a) : unit(sub(b, mul(a, dot(a, b))));
    return add(mul(a, Math.cos(theta * t)), mul(tangent, Math.sin(theta * t)));
  }

  function camera(point, view) {
    const [x, y, z] = point;
    const a = Math.cos(view.yaw),
      b = Math.sin(view.yaw);
    const c = Math.cos(view.pitch),
      d = Math.sin(view.pitch);
    const depth = a * z - b * x;
    return [a * x + b * z, c * y - d * depth, d * y + c * depth];
  }

  function visible(point, view) {
    const p = camera(point, view);
    const ray = sub(p, [0, 0, 4.2]);
    const q = mul(ray, clamp(-4.2 * ray[2] / dot(ray, ray)));
    return Math.hypot(q[0], q[1], 4.2 + q[2]) > .997;
  }

  function aim(point, zoom = .91) {
    return {
      yaw: -Math.atan2(point[0], point[2]),
      pitch: Math.asin(unit(point)[1]),
      zoom
    };
  }
  return {
    add,
    mul,
    sub,
    unit,
    dot,
    cross,
    clamp,
    ease,
    angle,
    east,
    from,
    sphere,
    camera,
    visible,
    aim
  };
})();
