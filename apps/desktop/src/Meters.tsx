import { useI18n } from './i18n/useI18n';
import { meterValue } from './liveState';

export type Levels = { mic: number; system: number };

const TICKS = 8;
const PERCENT = 100;

/** Eight ticks, lit from the left. The role=meter semantics and the 0..100 value are unchanged. */
function Meter({ label, rms }: { label: string; rms: number }) {
  const value = meterValue(rms);
  const lit = Math.ceil((value / PERCENT) * TICKS);
  return (
    <div className="meter-row">
      <span>{label}</span>
      <div role="meter" className="ticks" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        {Array.from({ length: TICKS }, (_, index) => <i key={index} data-lit={index < lit} />)}
      </div>
    </div>
  );
}

export function Meters({ levels }: { levels: Levels }) {
  const { t } = useI18n();
  return (
    <div aria-label={t('input_levels')} role="group" className="meters">
      <Meter label={t('me')} rms={levels.mic} />
      <Meter label={t('them')} rms={levels.system} />
    </div>
  );
}
