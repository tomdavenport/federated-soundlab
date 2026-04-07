function Panel({ title, meta, className = '', children }) {
  return (
    <section className={`lab-panel ${className}`.trim()}>
      <header className="lab-panel__header">
        <span className="lab-panel__title">{title}</span>
        {meta ? <span className="lab-panel__meta">{meta}</span> : null}
      </header>
      <div className="lab-panel__body">{children}</div>
    </section>
  )
}

export default Panel
