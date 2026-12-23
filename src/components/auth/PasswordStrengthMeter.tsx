import { Check, X } from 'lucide-react';
import { evaluateLocalPasswordStrength, MIN_PASSWORD_LENGTH } from '../../utils/authValidation';

export function PasswordStrengthMeter({ password }: { password: string }) {
  const result = evaluateLocalPasswordStrength(password);
  const barColors = [
    'bg-zinc-300 dark:bg-zinc-700',
    'bg-rose-500',
    'bg-amber-500',
    'bg-orange-400',
    'bg-emerald-500',
  ];

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-500 dark:text-zinc-400">Password strength (checked locally)</span>
        <span className="font-medium text-zinc-800 dark:text-zinc-200">{password ? result.label : 'Not entered'}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="img" aria-label={`Strength ${result.score} of 4: ${result.label}`}>
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              result.score >= step ? barColors[result.score] : 'bg-zinc-200 dark:bg-zinc-800'
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400 pt-0.5">
        <li className="flex items-center gap-1.5">
          {result.checks.minLength ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <X className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
          )}
          <span>At least {MIN_PASSWORD_LENGTH} characters</span>
        </li>
        <li className="flex items-center gap-1.5">
          {result.checks.notCommon ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <X className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
          )}
          <span>Not a common password</span>
        </li>
        <li className="flex items-center gap-1.5">
          {result.checks.hasMixedCase ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <X className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
          )}
          <span>Upper &amp; lower case</span>
        </li>
        <li className="flex items-center gap-1.5">
          {result.checks.hasNumber || result.checks.hasSymbol ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <X className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
          )}
          <span>Number or symbol</span>
        </li>
      </ul>
    </div>
  );
}
