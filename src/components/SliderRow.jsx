function SliderRow({ label, value, min, max, step = 1, display, onChange, description = '' }) {
  return (
    <label className="slider-row" title={description}>
      <span className="slider-row__label">{label}</span>
      <input
        className="slider-row__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        title={description}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="slider-row__value">{display}</span>
    </label>
  )
}

export default SliderRow
