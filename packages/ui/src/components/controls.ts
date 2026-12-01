import type { Html } from '@effect/ui/html'

/** A button. `solid` is the primary action; `quiet` sits inside a field group. */
export const Button = <M>(h: Html.H<M>, variant: 'solid' | 'quiet' = 'solid') =>
  h.button.class('button', `button-${variant}`).attr('type', 'button')

/** A square, icon-only control (social links, the theme toggle). Give it a visually hidden label. */
export const IconControl = <M>(h: Html.H<M>) => h.button.class('icon-control').attr('type', 'button')

/** The same look as `IconControl`, as a link. */
export const IconLink = <M>(h: Html.H<M>, href: string) => h.a.class('icon-control').attr('href', href)

/** A text input. `bare` drops its border to sit inside a `FieldGroup`. */
export const Input = <M>(h: Html.H<M>, variant: 'outlined' | 'bare' = 'outlined', invalid = false) =>
  h.input
    .class('input', `input-${variant}`, invalid && 'input-invalid')
    .attr('aria-invalid', invalid ? 'true' : undefined)

/** One bordered row that holds a bare input and a quiet button. */
export const FieldGroup = <M>(h: Html.H<M>, invalid = false) => h.div.class('field-group', invalid && 'field-invalid')
