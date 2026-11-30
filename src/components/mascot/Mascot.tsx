import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import styles from './Mascot.module.css'

const silhouette = `M104 68
  C114 58 107 43 105 34
  C104 27 111 25 114 32 L120 45
  C125 40 129 28 135 29
  C143 31 131 48 124 54
  C124 63 130 69 140 71
  C152 74 161 67 168 61
  C170 53 169 43 175 40
  C181 37 181 45 178 55
  C186 52 192 44 198 46
  C206 49 187 62 177 65
  C169 76 168 84 173 92
  C180 103 192 101 200 94
  C205 88 204 82 210 83
  C216 85 212 95 208 99
  C214 97 221 94 223 99
  C226 106 208 111 195 111
  C181 115 179 126 182 134
  C185 142 193 147 201 145
  C208 141 209 135 214 137
  C220 139 213 146 209 149
  C216 148 222 146 224 151
  C226 158 211 161 193 156
  C182 156 172 162 169 171
  C167 180 176 188 182 191
  C188 193 195 189 197 195
  C200 201 188 203 180 200
  C180 207 186 212 181 216
  C175 221 165 202 161 190
  C152 178 135 179 127 190
  C123 196 121 204 125 213
  C127 220 121 222 117 216 L112 203
  C107 208 105 217 99 217
  C91 217 97 207 100 203
  C108 192 107 187 101 183
  C95 177 85 178 76 183
  C70 188 70 199 64 201
  C58 204 57 198 61 189
  C55 192 49 199 45 195
  C40 190 51 182 59 178
  C68 172 72 165 69 157
  C65 148 58 145 51 146
  C40 148 34 160 28 159
  C21 158 26 149 34 142
  C28 143 19 142 19 137
  C19 131 28 132 35 133
  C43 135 47 135 53 131
  C64 124 62 113 57 105
  C52 98 44 99 35 99
  C28 99 19 96 19 91
  C19 86 23 85 29 88
  C34 91 41 91 45 90
  C39 84 35 78 37 73
  C40 67 45 73 48 79
  C53 87 58 91 65 90
  C74 90 81 85 82 76
  C83 66 78 58 71 54
  C65 51 56 50 54 45
  C52 38 60 37 73 45
  C71 39 65 32 70 28
  C75 24 80 30 83 39
  C86 46 86 53 90 60
  C94 67 100 71 104 68Z`

export type MascotMood = 'neutro' | 'feliz' | 'triste' | 'abandonado'

interface Props {
  mood: MascotMood
  dragging?: boolean
  landing?: boolean
  celebrating?: boolean
  opening?: boolean
}

// Piscar e olhar pros lados em intervalos aleatórios, para não parecer um loop mecânico
function useIdleLife(active: boolean) {
  const [blink, setBlink] = useState(false)
  const [look, setLook] = useState(0)

  useEffect(() => {
    if (!active) return
    let timer: number
    const loop = () => {
      timer = window.setTimeout(() => {
        setBlink(true)
        timer = window.setTimeout(() => {
          setBlink(false)
          setLook(Math.random() < 0.4 ? (Math.random() < 0.5 ? -1 : 1) : 0)
          loop()
        }, 140)
      }, 2000 + Math.random() * 4000)
    }
    loop()
    return () => window.clearTimeout(timer)
  }, [active])

  return { blink: active && blink, look: active ? look : 0 }
}

export default function Mascot({ mood, dragging = false, landing = false, celebrating = false, opening = false }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const firstRun = useRef(true)
  const { blink, look } = useIdleLife(mood !== 'feliz')

  // "Pop" rápido sempre que o humor muda (os olhos fazem crossfade, o corpo dá um squash)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    svgRef.current?.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.12, 0.86)', offset: 0.3 },
        { transform: 'scale(0.96, 1.07)', offset: 0.65 },
        { transform: 'scale(1)' },
      ],
      { duration: 380, easing: 'ease-out' },
    )
  }, [mood])

  const cls = [
    styles.root,
    styles[mood],
    opening ? styles.opening : '',
    dragging ? styles.dragging : '',
    landing ? styles.landing : '',
    celebrating ? styles.celebrate : '',
  ].join(' ')

  return (
    <div className={cls} style={{ '--look': look } as CSSProperties}>
      <div className={styles.float}>
        <svg ref={svgRef} className={styles.svg} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
          <g className={styles.body}>
            <path className={styles.soma} d={silhouette} />
            <g className={styles.cellDetails}>
              <ellipse cx="85" cy="92" rx="2.4" ry="3.8" transform="rotate(-28 85 92)" />
              <circle cx="75" cy="115" r="2" />
              <circle cx="103" cy="74" r="2.1" />
              <ellipse cx="148" cy="80" rx="2.3" ry="3.8" transform="rotate(29 148 80)" />
              <circle cx="172" cy="117" r="2.5" />
              <circle cx="167" cy="140" r="2" />
              <ellipse cx="149" cy="163" rx="2.2" ry="3.2" transform="rotate(-18 149 163)" />
              <circle cx="117" cy="174" r="2.5" />
              <ellipse cx="84" cy="154" rx="2.4" ry="3.7" transform="rotate(27 84 154)" />
            </g>
            <g fill="none" strokeLinecap="round">
              <path className={styles.signal} pathLength="100" d="M157 100Q174 104 189 104" />
              <path className={styles.signal} pathLength="100" d="M87 145Q78 153 76 163" />
              <path className={styles.signal} pathLength="100" d="M100 91Q108 76 115 65" />
            </g>
            <path className={styles.nucleus} d="M120 78C146 77 166 96 166 122C166 148 147 167 121 168C96 169 75 148 75 123C75 98 94 79 120 78Z" />
            <path className={styles.highlight} d="M91 105C102 87 126 83 142 93" />
            <g className={styles.look}>
              <ellipse className={styles.cheek} cx="97" cy="128" rx="6.5" ry="3.6" />
              <ellipse className={styles.cheek} cx="144" cy="128" rx="6.5" ry="3.6" />
              <g className={`${styles.blinkable} ${blink ? styles.blink : ''}`}>
                {mood === 'feliz' ? <path className={styles.faceLine} d="M101 116q5-7 10 0m19 0q5-7 10 0" /> : <>
                  <ellipse className={styles.eye} cx="106" cy="116" rx="4.8" ry={mood === 'neutro' ? 5.3 : 3.5} />
                  <ellipse className={styles.eye} cx="135" cy="116" rx="4.8" ry={mood === 'neutro' ? 5.3 : 3.5} />
                </>}
              </g>
              <path className={styles.faceLine} d={mood === 'triste' ? 'M114 138q6-6 13 0' : 'M113 131q7 10 15 0'} />
            </g>
          </g>
        </svg>
      </div>
    </div>
  )
}
