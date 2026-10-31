import { useToast } from '../stores/ui';
import { Icon } from './Icon';

export function Toasts() {
  const toasts = useToast((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={'toast' + (t.variant ? ' ' + t.variant : '')}>
          <Icon name={t.variant ? 'i-alert' : 'i-check-circle'} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
