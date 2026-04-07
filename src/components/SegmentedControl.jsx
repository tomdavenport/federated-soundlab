function SegmentedControl({ label, value, options, onChange, description = '' }) {
  return (
    <div className="segmented-row" title={description}>
      <span className="segmented-row__label">{label}</span>
      <div className="segmented-row__controls">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`segmented-row__button${
              value === option.id ? ' segmented-row__button--active' : ''
            }`}
            title={description}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default SegmentedControl
