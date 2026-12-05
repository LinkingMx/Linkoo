// LinkingNod: Linking's 16x16 pixel robot replaces Nod's mark. Frame follows currentColor; rays and eyes use the rose tokens.
// Place inside any SVG with a transform.
export function RobotPixels() {
  return (
    <>
    <g fill="var(--brand-ray)">
      <rect x="7" y="0" width="2" height="1" />
      <rect x="3" y="0" width="1" height="1" />
      <rect x="4" y="1" width="1" height="1" />
      <rect x="12" y="0" width="1" height="1" />
      <rect x="11" y="1" width="1" height="1" />
    </g>
    <g fill="currentColor">
      <rect x="7" y="2" width="2" height="2" />
      <rect x="3" y="4" width="10" height="1" />
      <rect x="3" y="13" width="10" height="1" />
      <rect x="2" y="5" width="1" height="8" />
      <rect x="13" y="5" width="1" height="8" />
      <rect x="1" y="7" width="1" height="4" />
      <rect x="14" y="7" width="1" height="4" />
      <rect x="4" y="6" width="8" height="6" />
    </g>
    <rect x="5" y="8" width="2" height="2" fill="var(--brand-eye)" />
    <rect x="9" y="8" width="2" height="2" fill="var(--brand-eye)" />
    </>
  );
}

export function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span className={`brand-glyph ${small ? 'brand-glyph-small' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 16 16" shapeRendering="crispEdges">
        <RobotPixels />
      </svg>
    </span>
  );
}

// Wordmark plus credit to the Nod project by n8n that LinkingNod is built on.
export function BrandName() {
  return (
    <span className="brand-name">
      <span className="brand-word">LinkingNod</span>
      <span className="brand-credit">by Nod</span>
    </span>
  );
}
