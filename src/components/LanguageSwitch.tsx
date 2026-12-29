import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function LanguageSwitch({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  return <Button type="button" variant="ghost" size="icon" className={cn('h-11 w-11 shrink-0 text-sm text-current', className)}
    aria-label={t('language.switch')} title={t('language.current')}
    onClick={() => setLocale(locale === 'en' ? 'zh-CN' : 'en')}>
    <span aria-hidden="true">{locale === 'en' ? '中' : 'EN'}</span>
  </Button>;
}
