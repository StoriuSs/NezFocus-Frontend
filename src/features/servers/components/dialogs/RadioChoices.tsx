import type { ReactNode } from 'react'

export interface RadioChoice<T extends string> {
    value: T
    label: string
    /** A second line under the label, `label` `text-tertiary`. */
    description?: string
}

/**
 * One choice of a few, as rows (C-24c RadioRow) under a legend: who may post
 * in a text channel (S-SET-05), who may start a study session (S-SET-06), and why one reports (11 S-MOD-05: none chosen at first, a
 * hint under the legend for a profile).
 * Real radio inputs, so the arrow keys move between them.
 */
export function RadioChoices<T extends string>({
    legend,
    name,
    value,
    choices,
    onChange,
    disabled,
    hint
}: {
    legend: string
    /** The radio group's name, one per form. */
    name: string
    /** Null: none chosen yet. */
    value: T | null
    choices: readonly RadioChoice<T>[]
    onChange: (value: T) => void
    disabled?: boolean
    /** A line under the legend, above the choices (`body-sm` `text-secondary`). */
    hint?: ReactNode
}) {
    return (
        <fieldset className='grid gap-2'>
            <legend className='mb-2 text-label text-text-secondary'>{legend}</legend>
            {hint ? <p className='text-body-sm text-text-secondary'>{hint}</p> : null}
            {choices.map((choice) => (
                <label key={choice.value} className='flex cursor-pointer items-start gap-3'>
                    <input
                        type='radio'
                        name={name}
                        value={choice.value}
                        checked={value === choice.value}
                        disabled={disabled}
                        onChange={() => onChange(choice.value)}
                        className='mt-0.5 size-[18px] shrink-0 cursor-pointer appearance-none rounded-full border-2 border-border-input bg-bg transition-colors duration-micro checked:border-[6px] checked:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1'
                    />
                    <span className='grid'>
                        <span className='text-body-sm text-text-primary'>{choice.label}</span>
                        {choice.description ? (
                            <span className='text-label text-text-tertiary'>{choice.description}</span>
                        ) : null}
                    </span>
                </label>
            ))}
        </fieldset>
    )
}
