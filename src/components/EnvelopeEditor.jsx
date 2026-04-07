import { useEffect, useEffectEvent, useRef } from 'react'

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function EnvelopeEditor({ patch, onChange }) {
  const svgRef = useRef(null)
  const dragRef = useRef(null)
  const width = 620
  const height = 132
  const pad = 14
  const usableWidth = width - pad * 2
  const floor = height - pad
  const ceiling = pad
  const attack = patch.envelope.attackMs
  const decay = patch.envelope.decayMs
  const sustain = patch.envelope.sustain
  const release = patch.envelope.releaseMs
  const sustainSpan = Math.max(140, patch.durationMs - attack - decay)
  const total = attack + decay + sustainSpan + release
  const x1 = pad + (attack / total) * usableWidth
  const x2 = x1 + (decay / total) * usableWidth
  const x3 = pad + usableWidth - (release / total) * usableWidth
  const sustainY = ceiling + (1 - sustain) * (floor - ceiling)
  const path = `M ${pad} ${floor} L ${x1} ${ceiling} L ${x2} ${sustainY} L ${x3} ${sustainY} L ${pad + usableWidth} ${floor}`

  const updateFromPointer = useEffectEvent((event) => {
    if (!dragRef.current || !svgRef.current) {
      return
    }

    const rect = svgRef.current.getBoundingClientRect()
    const x = clamp(((event.clientX - rect.left) / rect.width) * usableWidth, 0, usableWidth)
    const y = clamp(((event.clientY - rect.top) / rect.height) * (floor - ceiling), 0, floor - ceiling)
    const ratioX = x / usableWidth
    const ratioY = y / (floor - ceiling)

    if (dragRef.current.handle === 'attack') {
      onChange({
        attackMs: Math.round(clamp(total * ratioX, 1, 900)),
      })
      return
    }

    if (dragRef.current.handle === 'decay') {
      const nextAttack = patch.envelope.attackMs
      const decayStartRatio = nextAttack / total
      const decayRatio = clamp(ratioX - decayStartRatio, 0.01, 0.72)

      onChange({
        decayMs: Math.round(clamp(total * decayRatio, 10, 1_600)),
        sustain: clamp(1 - ratioY, 0, 1),
      })
      return
    }

    if (dragRef.current.handle === 'release') {
      const releaseRatio = clamp(1 - ratioX, 0.01, 0.72)

      onChange({
        releaseMs: Math.round(clamp(total * releaseRatio, 10, 1_600)),
      })
    }
  })

  const stopDrag = useEffectEvent(() => {
    dragRef.current = null
  })

  useEffect(() => {
    window.addEventListener('mousemove', updateFromPointer)
    window.addEventListener('mouseup', stopDrag)

    return () => {
      window.removeEventListener('mousemove', updateFromPointer)
      window.removeEventListener('mouseup', stopDrag)
    }
  }, [])

  return (
    <div className="envelope-editor" title="Drag the handles to shape attack, decay, sustain, and release.">
      <div className="envelope-editor__label">ENVELOPE EDITOR</div>
      <svg
        ref={svgRef}
        className="envelope-editor__svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Envelope editor"
      >
        {Array.from({ length: 9 }, (_, index) => (
          <line
            key={`env-v-${index}`}
            className="envelope-editor__gridline"
            x1={pad + (index / 8) * usableWidth}
            x2={pad + (index / 8) * usableWidth}
            y1={ceiling}
            y2={floor}
          />
        ))}
        {Array.from({ length: 5 }, (_, index) => (
          <line
            key={`env-h-${index}`}
            className="envelope-editor__gridline"
            x1={pad}
            x2={pad + usableWidth}
            y1={ceiling + (index / 4) * (floor - ceiling)}
            y2={ceiling + (index / 4) * (floor - ceiling)}
          />
        ))}
        <path className="envelope-editor__path envelope-editor__path--glow" d={path} />
        <path className="envelope-editor__path" d={path} />

        {[
          { handle: 'attack', x: x1, y: ceiling, label: 'A' },
          { handle: 'decay', x: x2, y: sustainY, label: 'D/S' },
          { handle: 'release', x: x3, y: sustainY, label: 'R' },
        ].map((point) => (
          <g key={point.handle}>
            <circle
              className="envelope-editor__handle"
              cx={point.x}
              cy={point.y}
              r="5"
              onMouseDown={(event) => {
                event.preventDefault()
                dragRef.current = { handle: point.handle }
              }}
            />
            <text className="envelope-editor__text" x={point.x + 8} y={point.y - 8}>
              {point.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

export default EnvelopeEditor
