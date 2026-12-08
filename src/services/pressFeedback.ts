/** Opacity stays so a press is still visible. Scale is decorative and drops when Reduce Motion is on. */
export function pressFeedback(pressed: boolean, reduceMotion: boolean, scale = 0.98) {
  if (!pressed) {
    return null;
  }
  if (reduceMotion) {
    return { opacity: 0.88 };
  }
  return { opacity: 0.88, transform: [{ scale }] };
}

/** Keep the press colour or opacity, and drop a scale transform when Reduce Motion is on. */
export function decorativePress<T extends Record<string, unknown>>(
  style: T | false | null | undefined,
  reduceMotion: boolean
) {
  if (!style) {
    return null;
  }
  if (!reduceMotion || !Object.prototype.hasOwnProperty.call(style, "transform")) {
    return style;
  }
  const { transform: _transform, ...rest } = style;
  return rest;
}
