import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import styles from './Mascot.module.css'

const silhouette = `M109 83
  C111 72 115 61 116 52
  C116 42 108 35 103 27
  C99 21 96 15 97 10
  C104 14 108 24 117 34
  C117 23 122 14 124 5
  C129 16 127 26 123 39
  C133 35 136 27 141 18
  C145 25 141 35 134 42
  C142 43 155 36 161 39
  C156 45 141 49 131 50
  C126 63 130 76 139 84
  C148 92 159 99 169 97
  C181 94 192 82 198 73
  C204 65 202 56 205 49
  C206 46 209 43 211 42
  C211 51 207 57 210 63
  C220 59 225 50 232 45
  C230 55 225 63 215 68
  C210 71 208 75 206 79
  C215 77 228 78 236 82
  C229 86 214 83 203 86
  C198 90 195 94 192 99
  C203 97 218 100 227 94
  C226 101 216 104 206 104
  C196 104 191 104 187 107
  C175 118 161 130 159 141
  C156 155 165 165 174 173
  C184 174 194 168 200 162
  C199 170 192 178 181 179
  C185 185 194 187 204 190
  C209 192 212 195 215 199
  C202 196 192 191 186 191
  C189 201 195 206 201 214
  C205 220 206 224 204 228
  C197 219 189 213 185 205
  C184 215 188 224 186 233
  C181 231 178 221 178 213
  C176 199 174 190 167 184
  C163 190 161 198 160 207
  C156 203 155 196 158 187
  C159 183 161 180 160 177
  C148 168 134 160 123 157
  C107 153 100 168 94 182
  C90 191 86 206 82 219
  C80 225 78 230 74 233
  C74 221 79 207 81 198
  C73 205 68 218 63 228
  C59 234 55 237 52 236
  C59 226 60 212 70 200
  C63 205 52 208 43 204
  C49 200 58 201 65 197
  C70 194 76 187 79 181
  C73 185 67 181 66 175
  C71 178 79 177 84 169
  C92 154 79 141 77 128
  C75 118 80 107 75 102
  C66 94 51 96 41 98
  C33 101 30 108 26 112
  C26 104 31 100 35 97
  C25 99 13 101 6 98
  C3 96 2 93 2 91
  C10 95 18 94 29 91
  C18 87 7 81 3 74
  C15 79 22 83 32 85
  C29 78 23 72 18 66
  C15 63 15 58 14 56
  C25 62 29 68 35 77
  C39 83 42 84 47 84
  C42 77 43 68 45 63
  C48 69 46 76 53 82
  C65 84 75 89 87 89
  C96 90 104 89 109 83Z`

export type MascotMood = 'neutro' | 'feliz' | 'triste' | 'abandonado'

interface Props {
  mood: MascotMood
  dragging?: boolean
  landing?: boolean
  celebrating?: boolean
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

export default function Mascot({ mood, dragging = false, landing = false, celebrating = false }: Props) {
  const id = useId()
  const silhouetteId = id + '-silhouette'
  const clipId = id + '-clip'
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
    dragging ? styles.dragging : '',
    landing ? styles.landing : '',
    celebrating ? styles.celebrate : '',
  ].join(' ')

  return (
    <div className={cls} style={{ '--look': look } as CSSProperties}>
      <div className={styles.float}>
        <svg ref={svgRef} className={styles.svg} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
          <defs><clipPath id={clipId}><use href={'#' + silhouetteId} /></clipPath></defs>
          <g className={styles.body}>
            <path id={silhouetteId} className={styles.soma} d={silhouette} />
            <g className={styles.cellDetails} aria-hidden="true">
              <ellipse cx="107" cy="88" rx="2.4" ry="5" transform="rotate(25 107 88)" />
              <ellipse cx="134" cy="86" rx="2.5" ry="4" transform="rotate(-30 134 86)" />
              <ellipse cx="93" cy="111" rx="2.2" ry="4.1" transform="rotate(12 93 111)" />
              <ellipse cx="152" cy="113" rx="2.4" ry="4.6" transform="rotate(28 152 113)" />
              <ellipse cx="96" cy="145" rx="2.5" ry="5" transform="rotate(-20 96 145)" />
              <ellipse cx="142" cy="151" rx="2.4" ry="4.6" transform="rotate(-38 142 151)" />
            </g>
            <g fill="none" strokeLinecap="round" clipPath={'url(#' + clipId + ')'}>
              <path className={styles.signal} pathLength="100" d="M142 118C170 116 187 95 204 79 C211 71 225 65 229 52" />
              <path className={styles.signal} pathLength="100" d="M105 136C92 157 93 177 78 196 C69 207 63 222 54 233" />
              <path className={styles.signal} pathLength="100" d="M111 104C119 82 119 62 122 43 C123 31 125 22 125 13" />
            </g>
            <path className={styles.nucleus} d="M123 96C137 95 147 104 147 119C147 133 136 144 123 145C109 146 99 137 98 122C97 108 106 98 123 96Z" />
            <g className={styles.look}>
              <g className={`${styles.blinkable} ${blink ? styles.blink : ''}`}>
                {mood === 'feliz' ? <path className={styles.faceLine} d="M105 121q5-7 10 0m14 0q5-7 10 0" /> : <>
                  <ellipse fill="#ffffff" cx="111" cy="119" rx="3.7" ry={mood === 'neutro' ? 5.8 : 3.6} />
                  <ellipse fill="#ffffff" cx="133" cy="119" rx="3.7" ry={mood === 'neutro' ? 5.8 : 3.6} />
                </>}
                <path className={styles.faceLine} d={mood === 'triste' ? 'M118 133q4-5 9 0' : 'M118 130q4 4 9 0'} />
              </g>
            </g>
          </g>
        </svg>
      </div>
    </div>
  )
}
