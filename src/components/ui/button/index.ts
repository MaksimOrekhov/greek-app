import { cva, type VariantProps } from 'class-variance-authority'

export { default as Button } from './Button.vue'

export const buttonVariants = cva(
  'inline-flex min-h-control min-w-0 items-center justify-center gap-2 rounded-control border border-solid border-transparent px-3 py-2 text-sm leading-snug font-semibold text-center no-underline transition-colors duration-(--ui-transition) disabled:cursor-not-allowed disabled:opacity-55 aria-busy:cursor-wait [&>svg]:shrink-0 [overflow-wrap:anywhere]',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary-active',
        secondary: 'bg-secondary text-foreground enabled:hover:bg-accent enabled:active:bg-muted',
        outline: 'border-control-border bg-surface text-foreground enabled:hover:bg-accent enabled:active:bg-muted',
        ghost: 'bg-transparent text-foreground enabled:hover:bg-accent enabled:active:bg-muted',
        destructive: 'bg-destructive text-primary-foreground enabled:hover:bg-destructive-hover enabled:active:bg-destructive-hover',
        icon: 'bg-transparent text-foreground enabled:hover:bg-accent enabled:active:bg-muted',
      },
      size: {
        default: '',
        icon: 'min-w-control px-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
