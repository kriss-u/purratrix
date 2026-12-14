const DEFAULT_SIZES: Record<string, [number, number]> = {
  key_step: [170, 64],
  mandatory: [166, 48],
  optional: [166, 48],
  anytime: [166, 44],
  recommended: [166, 80],
  alternative: [166, 46],
  condition: [120, 32],
  deadline: [100, 32],
  callout: [140, 120],
  milestone: [200, 64],
  group_box: [190, 120],
  subroadmap_group: [190, 140],
}

/** The width and height, in pixels, a newly added node of this type starts with. */
export function defaultSize(typeKey: string): [number, number] {
  return DEFAULT_SIZES[typeKey] ?? [170, 64]
}
