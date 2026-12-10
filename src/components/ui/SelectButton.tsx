import { forwardRef, type InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface SelectButtonOption<T extends string> {
  value: T
  label: string
}

interface SelectButtonProps<T extends string> extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value'> {
  options: SelectButtonOption<T>[]
  name: string
}

/** Segmented single choice backed by native radios, so keyboard, form state and a11y come for free. */
function SelectButtonInner<T extends string>(
  { options, name, className, id, ...inputProps }: SelectButtonProps<T>,
  ref: React.ForwardedRef<HTMLInputElement>,
) {
  return (
    <div className={cn('inline-flex w-fit overflow-hidden rounded border border-mono-e5 bg-mono-w', className)}>
      {options.map((opt) => (
        <label key={opt.value} className="relative border-r border-mono-e5 last:border-r-0">
          <input
            ref={ref}
            type="radio"
            name={name}
            id={id ? `${id}-${opt.value}` : undefined}
            value={opt.value}
            className="peer sr-only"
            {...inputProps}
          />
          <span
            className={cn(
              'block cursor-pointer select-none px-4 py-2 text-[13px] font-medium text-mono-5 transition-colors',
              'peer-not-checked:hover:bg-mono-f5 peer-not-checked:hover:text-mono-1',
              'peer-checked:bg-mono-0 peer-checked:text-mono-w',
              'peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-mono-5',
              'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
            )}
          >
            {opt.label}
          </span>
        </label>
      ))}
    </div>
  )
}

export const SelectButton = forwardRef(SelectButtonInner) as <T extends string>(
  props: SelectButtonProps<T> & { ref?: React.Ref<HTMLInputElement> },
) => ReturnType<typeof SelectButtonInner>
