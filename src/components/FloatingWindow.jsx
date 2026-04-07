import { useEffect, useEffectEvent, useRef } from 'react'

function FloatingWindow({ title, meta, position, onPositionChange, onClose, children }) {
  const dragRef = useRef(null)

  const handleMove = useEffectEvent((event) => {
    if (!dragRef.current) {
      return
    }

    const nextX = Math.max(8, dragRef.current.originX + event.clientX - dragRef.current.startX)
    const nextY = Math.max(42, dragRef.current.originY + event.clientY - dragRef.current.startY)
    onPositionChange({ x: nextX, y: nextY })
  })

  const handleUp = useEffectEvent(() => {
    dragRef.current = null
  })

  useEffect(() => {
    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)

    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }
  }, [])

  return (
    <section
      className="floating-window"
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
    >
      <header
        className="floating-window__titlebar"
        onMouseDown={(event) => {
          dragRef.current = {
            startX: event.clientX,
            startY: event.clientY,
            originX: position.x,
            originY: position.y,
          }
        }}
      >
        <span className="floating-window__title">{title}</span>
        <span className="floating-window__meta">{meta}</span>
        <button type="button" className="floating-window__close" onClick={onClose}>
          X
        </button>
      </header>
      <div className="floating-window__body">{children}</div>
    </section>
  )
}

export default FloatingWindow
