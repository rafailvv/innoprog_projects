import { ReactNode, useState } from 'react'
import { mediaPath } from '../http'
import { ProjectExample } from '../models/types'
import './Guide.css'

function inline(value: string) {
    return value.split(/(`[^`]+`)/g).map((part, i) =>
        i % 2 ? <code key={i}>{part.slice(1, -1)}</code> : part)
}

export function Text({ value, scale }: { value?: string, scale?: boolean }) {
    const blocks: ReactNode[] = []
    const lines = value?.split(/\r?\n/).map(line => line.trim()) ?? []
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        if (!line) continue
        if (line.startsWith('## ')) blocks.push(<h3 key={i}>{inline(line.slice(3))}</h3>)
        else if (line.startsWith('- ')) {
            const items = [line]
            while (lines[i + 1]?.startsWith('- ')) items.push(lines[++i])
            blocks.push(<ul key={i}>{items.map((item, index) => <li key={index}>{inline(item.slice(2))}</li>)}</ul>)
        } else blocks.push(<p key={i}>{inline(line)}</p>)
    }
    return <div className="guide">{blocks}
        {scale && <details>
            <summary>Как получить зачёт за этап</summary>
            <p>Этап засчитывается, когда преподаватель или редактор ставит 4 или 5. Баллы в списке этапов показывают вес каждого из них.</p>
            <ul>
                <li>5 — выполнены все требования и дополнительное задание.</li>
                <li>4 — выполнены все обязательные требования.</li>
                <li>3 — основной сценарий работает частично.</li>
                <li>2 — готовы только отдельные части.</li>
                <li>1 — результат не удалось воспроизвести.</li>
            </ul>
        </details>}
    </div>
}

export function Example({ example }: { example: ProjectExample }) {
    const [broken, setBroken] = useState(false)
    const src = mediaPath(example.image)
    return <section className="guide example">
        {src && !broken && <a href={src} target="_blank" rel="noreferrer" aria-label={'Увеличить схему. ' + example.heading}>
            <img src={src} loading="lazy" alt={example.heading} onError={() => setBroken(true)} />
        </a>}
        <div>
            <h3>{example.heading}</h3>
            <p>{example.explanation}</p>
            <p><strong>Проверь себя. </strong>{example.question}</p>
            <details><summary>Сверить ответ</summary><p>{example.answer}</p></details>
        </div>
    </section>
}
