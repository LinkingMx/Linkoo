import { SearchPicker } from './search-picker';
import { t } from '../../shared/i18n';

const timeZoneLabels = () => ({
  choose: t('Choose time zone'),
  search: t('Search time zones'),
  placeholder: t('Search city or time zone'),
  clear: t('Clear time zone search'),
  list: t('Time zones'),
  empty: t('No time zones found.'),
});

export function TimeZonePicker({
  zones,
  ...props
}: {
  value: string;
  zones: string[];
  disabled?: boolean;
  labelledBy: string;
  onChange(value: string): void;
}) {
  return (
    <SearchPicker
      {...props}
      options={zones.map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }))}
      labels={timeZoneLabels()}
    />
  );
}
