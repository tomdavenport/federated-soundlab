function LcdReadout({ label, value, wide = false, description = '' }) {
  return (
    <div className={`lcd-readout${wide ? ' lcd-readout--wide' : ''}`} title={description}>
      <span className="lcd-readout__label">{label}</span>
      <span className="lcd-readout__value">{value}</span>
    </div>
  )
}

export default LcdReadout
