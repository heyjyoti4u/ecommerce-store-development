import Link from 'next/link'

/** Says why a page is empty and always offers a way forward. */
export default function EmptyState({ icon, title, text, action, secondary }: {
  icon?: React.ReactNode
  title: string
  text?: string
  action?: { label: string; href?: string; onClick?: () => void }
  secondary?: { label: string; href: string }
}) {
  return <div className="empty-state">
    {icon && <span className="empty-state-icon" aria-hidden="true">{icon}</span>}
    <h2>{title}</h2>
    {text && <p>{text}</p>}
    {action && (action.href
      ? <Link className="button-dark" href={action.href}>{action.label}</Link>
      : <button type="button" className="button-dark" onClick={action.onClick}>{action.label}</button>)}
    {secondary && <Link className="text-link" href={secondary.href}>{secondary.label}</Link>}
  </div>
}
