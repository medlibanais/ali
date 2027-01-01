// The words of the interview: each question, and each answer as the person
// would say it. Shared by the chat and the reveal at the end.

import { useTranslation } from 'react-i18next';
import { appLocale, labelFor } from '../../i18n';
import { PILLAR_LABELS } from '../../theme/tokens';
import { withOwnWords, type Draft, type Step } from './interview';

type NumberStep = Extract<Step, { kind: 'number' }>;

export function useWording(draft: Draft) {
  const { t } = useTranslation();
  const question = (step: Step): string =>
    step.id === 'focus' ? t('interview.focus', { name: draft.firstName.trim() }) : t(`interview.${step.id}`);
  const amount = (step: NumberStep, value: number): string =>
    step.unit === 'times'
      ? t('interview.times', { count: value })
      : t(`interview.${step.unit}`, { value: value.toLocaleString(appLocale()) });
  /** Null when there is no answer. */
  const answer = (step: Step): string | null => {
    switch (step.kind) {
      case 'intro':
        return null;
      case 'text':
        return draft[step.field].trim() || null;
      case 'pillar':
        return draft.focus ? PILLAR_LABELS[draft.focus] : null;
      case 'choice':
        return draft[step.field] ? labelFor('options', draft[step.field]) : null;
      case 'many':
        return (
          withOwnWords(draft[step.field].map((o) => labelFor('options', o)), draft[step.other]).join(t('interview.comma')) ||
          null
        );
      case 'number':
        return amount(step, draft[step.field]);
    }
  };
  return { question, answer, amount };
}
