import { t } from '../../shared/i18n';
import { useEffect, useId, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import type { Activity } from '../../shared/contracts';
import { useMascotAnimated } from '../lib/mascot-motion';
import { Check, ChevronDown } from './icons';

const quietMinutes = (since: string) => Math.floor((Date.now() - Date.parse(since)) / 60_000);

export const idleWords = [
  t('Nodding along…'),
  t('Nodding thoughtfully…'),
  t('Connecting the nodes…'),
  t('Wiring it up…'),
  t('Untangling the wires…'),
  t('Plugging in…'),
  t('Workflowing…'),
  t('Tracing the flow…'),
  t('Following the thread…'),
  t('Joining the dots…'),
  t('Lining up the dominoes…'),
  t('Lining things up…'),
  t('Sketching a plan…'),
  t('Doodling on a napkin…'),
  t('Mapping it out…'),
  t('Picking a path…'),
  t('Rummaging…'),
  t('Sorting the pile…'),
  t('Shuffling the deck…'),
  t('Squinting at the details…'),
  t('Reading between the lines…'),
  t('Turning it over…'),
  t('Weighing it up…'),
  t('Chasing a hunch…'),
  t('Putting two and two together…'),
  t('Counting on fingers…'),
  t('Rolling up sleeves…'),
  t('Looking under the hood…'),
  t('Dusting off the toolbox…'),
  t('Warming up the gears…'),
  t('Oiling the cogs…'),
  t('Flipping switches…'),
  t('Tuning in…'),
  t('Humming quietly…'),
  t('Untying knots…'),
  t('Nudging the pieces…'),
  t('Polishing the plan…'),
  t('Gathering threads…'),
  t('Finding the right drawer…'),
  t('Fitting the puzzle together…'),
];

function useQuietMinutes(since: string, enabled: boolean) {
  const [minutes, setMinutes] = useState(() => quietMinutes(since));
  useEffect(() => {
    setMinutes(quietMinutes(since));
    if (!enabled) return;
    const timer = setInterval(() => setMinutes(quietMinutes(since)), 15_000);
    return () => clearInterval(timer);
  }, [since, enabled]);
  return enabled && minutes > 0 ? minutes : 0;
}

function useIdleWord(idle: boolean) {
  const enabled = useMascotAnimated() && idle;
  const [order] = useState(() => {
    const words = [...idleWords];
    for (let index = words.length - 1; index > 0; index--) {
      const pick = Math.floor(Math.random() * (index + 1));
      [words[index], words[pick]] = [words[pick]!, words[index]!];
    }
    return words;
  });
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % order.length), 2500);
    return () => clearInterval(timer);
  }, [enabled, order]);
  return enabled ? order[index]! : t('Working…');
}

export function LiveLine({
  item,
  quiet = true,
  history = true,
  clipped = false,
}: {
  item?: Activity;
  quiet?: boolean;
  history?: boolean;
  clipped?: boolean;
}) {
  const labelId = useId();
  const label = useRef<HTMLSpanElement>(null);
  const step = item?.step?.trim();
  const site = item?.doing === 'tool' ? item.site : null;
  const minutes = useQuietMinutes(item?.quietSince ?? '', quiet && Boolean(item));
  const work =
    item?.doing === 'tool'
      ? item.tool
      : item?.doing === 'model' && minutes && item.model
        ? t('Waiting for {model}', { model: item.model })
        : undefined;
  const described = step || (site && t('Using {site}', { site })) || work;
  const queued = item?.doing === 'queued';
  const word = useIdleWord(!described && !queued);
  const meta = [step ? site || work : null, minutes ? t('{minutes} min', { minutes }) : null]
    .filter(Boolean)
    .join(' · ');
  useEffect(() => {
    if (label.current) label.current.title = described ? (label.current.textContent ?? '') : '';
  }, [described, meta]);
  const current = (
    <span className="live-line-current" id={labelId} role="status" ref={label}>
      {described ? (
        <Markdown allowedElements={[]} unwrapDisallowed>
          {described}
        </Markdown>
      ) : queued ? (
        t('Working…')
      ) : (
        <>
          <span className="sr-only">{t('Working…')}</span>
          <span aria-hidden="true">{word}</span>
        </>
      )}
      {meta && ` · ${meta}`}
    </span>
  );
  const recent = item?.recent ?? [];
  if (!history || !item || !(recent.length || (clipped && described))) return current;
  return (
    <details className="live-line" key={item.turnId}>
      <summary aria-labelledby={labelId}>
        {current}
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      {recent.length > 0 && (
        <ol aria-label={t('Recent completed activity')}>
          {recent.map((entry) => (
            <li key={entry.id}>
              <Check size={12} aria-hidden="true" />
              <span>
                <Markdown allowedElements={[]} unwrapDisallowed>
                  {entry.summary}
                </Markdown>
                {entry.site && <span className="live-line-site"> · {entry.site}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
