/**
 * Where to draw each candidate of the preference graph, in CSS pixels for a
 * given width, so that text keeps a readable size on a phone.
 */

export interface GraphNode {
  x: number;
  y: number;
  /** The name, shortened if it doesn't fit beside the graph. */
  label: string;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
  baseline: 'auto' | 'middle' | 'hanging';
}

export interface GraphLayout {
  width: number;
  height: number;
  fontSize: number;
  /** Radius of the circle drawn for a candidate. */
  nodeRadius: number;
  /** Length of an arrowhead. */
  arrowSize: number;
  /** Radius of the invisible circle around it that can be tapped. */
  hitRadius: number;
  /** In the order the names were given: clockwise from the top. */
  nodes: GraphNode[];
}

const MIN_WIDTH = 280;
const MAX_RADIUS = 300;
/** Space along the outline for each candidate, enough to tap one. */
const NODE_SPACING = 24;

/**
 * Roughly how wide a text is, in multiples of its font size. An estimate on
 * the wide side: measuring would tie the layout to the fonts of each device.
 */
export function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (char.codePointAt(0)! >= 0x1100) width += 1;
    else if (/[\p{Lu}mw]/u.test(char)) width += 0.7;
    else width += 0.53;
  }
  return width;
}

/** The text, cut short with an ellipsis if it is wider than `maxWidth`. */
export function fitText(text: string, maxWidth: number): string {
  if (textWidth(text) <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1 && textWidth(chars.join('') + '…') > maxWidth)
    chars.pop();
  return chars.join('').trimEnd() + '…';
}

export function graphLayout(names: string[], available: number): GraphLayout {
  const width = Math.max(MIN_WIDTH, Math.floor(available));
  const small = width < 600;
  const fontSize = small ? 13 : 17;
  const nodeRadius = small ? 9 : 14;
  const gap = nodeRadius + 6;

  const maxLabel = (width * (small ? 0.24 : 0.27)) / fontSize;
  const labels = names.map((name) => fitText(name, maxLabel));
  const labelSpace = Math.max(0, ...labels.map(textWidth)) * fontSize;

  const rx = Math.min(MAX_RADIUS, width / 2 - gap - labelSpace);
  // Stretch the circle downwards when it is too short for this many names.
  const ry = Math.max(rx, (names.length * NODE_SPACING) / (2 * Math.PI));
  // With many names, the ones at the very top and bottom are centred right
  // between their neighbours, so move them out of the way by one line.
  const lift = names.length > 8 ? fontSize : 0;
  const height = Math.ceil(2 * (ry + gap + lift + 1.5 * fontSize));

  const nodes = labels.map((label, k): GraphNode => {
    const angle = -Math.PI / 2 + (2 * Math.PI * k) / labels.length;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const centred = Math.abs(cos) < 0.05;
    return {
      x: width / 2 + rx * cos,
      y: height / 2 + ry * sin,
      label,
      labelX: width / 2 + (rx + gap) * cos,
      labelY: height / 2 + (ry + gap + (centred ? lift : 0)) * sin,
      anchor: centred ? 'middle' : cos > 0 ? 'start' : 'end',
      baseline: sin < -0.8 ? 'auto' : sin > 0.8 ? 'hanging' : 'middle',
    };
  });
  return {
    width,
    height,
    fontSize,
    nodeRadius,
    arrowSize: small ? 6 : 14,
    hitRadius: small ? 12 : 16,
    nodes,
  };
}
