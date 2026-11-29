import type { FieldResult } from './report';

export const TOP_FRAME_ID = 0;

/** One frame of a tab, as `webNavigation.getAllFrames` describes it. */
export interface FrameInfo {
  frameId: number;
  url: string;
}

/**
 * The origins of the tab's frames the engine could not be injected into,
 * once each, in frame order. Frames without an origin a host permission can
 * name (`about:blank`, `data:`, error pages) are left out: no grant helps them.
 */
export function unreachableOrigins(
  frames: readonly FrameInfo[],
  injected: Iterable<number>,
): string[] {
  const reached = new Set(injected);
  const origins = new Set<string>();
  for (const { frameId, url } of frames) {
    if (reached.has(frameId)) continue;
    const origin = grantableOrigin(url);
    if (origin !== undefined) origins.add(origin);
  }
  return [...origins];
}

function grantableOrigin(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const { protocol, origin } = new URL(url);
  return protocol === 'http:' || protocol === 'https:' ? origin : undefined;
}

/**
 * The host permission patterns that reach these origins: `scheme://host/*`.
 * Match patterns ignore the port, so one pattern covers every port of a host.
 */
export function grantPatterns(origins: readonly string[]): string[] {
  const patterns = origins.map((origin) => {
    const { protocol, hostname } = new URL(origin);
    return `${protocol}//${hostname}/*`;
  });
  return [...new Set(patterns)];
}

/** One frame's part of a page fill. */
export interface FrameFields {
  frameId: number;
  fields: readonly FieldResult[];
}

/**
 * One report's field list from every frame's, in frame order. Keys are only
 * unique per frame, so each child frame's field carries its `frameId`; the
 * top frame's fields carry none.
 */
export function mergeFrameFields(frames: readonly FrameFields[]): FieldResult[] {
  return frames.flatMap(({ frameId, fields }) =>
    frameId === TOP_FRAME_ID ? fields : fields.map((field) => ({ ...field, frameId })),
  );
}
