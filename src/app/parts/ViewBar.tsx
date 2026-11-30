// Slim bar above the screens that run outside the dashboard (student and
// parent portal, pay-by-link, receipt): a way back, what this screen is,
// and what to try on it.

import { Icon, type IconName } from '@demo/shell';

export function ViewBar({ icon, title, hint, back, onBack }: {
  icon: IconName; title: string; hint: string; back: string; onBack: () => void;
}) {
  return (
    <div className="vbar">
      <button className="vbar-back" onClick={onBack}><Icon name="left" size={15} />{back}</button>
      <span className="vbar-what">
        <i><Icon name={icon} size={13} /></i>
        <b>{title}</b>
        <span>{hint}</span>
      </span>
    </div>
  );
}
