function Meter({ label, value, description = '' }) {
  const width = `${Math.max(0, Math.min(1, value)) * 100}%`

  return (
    <div className="meter-row" title={description}>
      <span className="meter-row__label">{label}</span>
      <span className="meter-row__track">
        <span className="meter-row__fill" style={{ width }} />
      </span>
      <span className="meter-row__value">{Math.round(Math.max(0, Math.min(1, value)) * 100)}</span>
    </div>
  )
}

export default Meter
