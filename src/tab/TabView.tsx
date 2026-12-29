import * as alphaTab from '@coderline/alphatab';
import { useEffect, useRef, useState } from 'react';
import './tabView.css';

interface BarBox {
  bar: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Draws one track of a tab. Bars are written bars, counted from 0. */
export function TabView(props: {
  score: alphaTab.model.Score;
  trackIndex: number;
  onBarClick?(bar: number): void;
  /** Shown above bars, in place of the names in the file. */
  labels?: Map<number, string>;
}) {
  const { score, trackIndex, onBarClick, labels } = props;
  const host = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<BarBox[]>([]);
  const [error, setError] = useState('');
  const ownLabels = labels !== undefined;

  useEffect(() => {
    if (!host.current) return;
    const settings = new alphaTab.Settings();
    settings.core.fontDirectory = `${import.meta.env.BASE_URL}font/`;
    settings.core.enableLazyLoading = false;
    settings.player.playerMode = alphaTab.PlayerMode.Disabled;
    settings.display.staveProfile = alphaTab.StaveProfile.Tab;
    if (ownLabels) {
      settings.notation.elements.set(alphaTab.NotationElement.EffectMarker, false);
      settings.display.firstSystemPaddingTop = LABEL_HEIGHT;
      settings.display.systemPaddingTop = LABEL_HEIGHT;
    }
    const api = new alphaTab.AlphaTabApi(host.current, settings);
    api.error.on((e) => setError(e.message));
    // Also runs after the width changes, because the bars move then.
    api.postRenderFinished.on(() => {
      const systems = api.boundsLookup?.staffSystems ?? [];
      setBoxes(
        systems.flatMap((system) =>
          system.bars.map(({ index, realBounds: { x, y, w, h } }) => ({ bar: index, left: x, top: y, width: w, height: h })),
        ),
      );
    });
    api.renderScore(score, [trackIndex]);
    return () => {
      setBoxes([]);
      setError('');
      api.destroy();
    };
  }, [score, trackIndex, ownLabels]);

  return (
    <div className="tab-view">
      {error && <p role="alert">The tab can't be drawn: {error}</p>}
      <div ref={host} />
      {boxes.map(({ bar, ...box }) => {
        const label = labels?.get(bar);
        return (
          <div key={bar} className="tab-bar" style={box}>
            {label && <strong style={{ top: -LABEL_HEIGHT }}>{label}</strong>}
            {onBarClick && (
              <button
                type="button"
                id={`tab-bar-${bar}`}
                aria-label={`Bar ${bar + 1}${label ? `, ${label}` : ''}`}
                onClick={() => onBarClick(bar)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

const LABEL_HEIGHT = 24;
