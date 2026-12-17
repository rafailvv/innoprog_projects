import { useState } from 'react'
import { Text } from './Guide'
import { Icon } from './Header'

export function WritingField({label, value, placeholder, onChange, rows = 5, id}: {
    label: string, value: string, placeholder: string, onChange: (text: string) => void, rows?: number, id?: string
}) {
    const [preview, show] = useState(false)
    return <div className="writing">
        <div className="writing-head">
            <strong>{label}</strong>
            <button type="button" aria-pressed={preview} disabled={!value} onClick={() => show(!preview)}>
                {preview ? 'К тексту' : 'Как увидит ученик'}
            </button>
        </div>
        {preview ? <div className="text-preview"><Text value={value}/></div> :
            <textarea id={id} aria-label={label} placeholder={placeholder} rows={rows} maxLength={1000}
                value={value} onChange={event => onChange(event.target.value)} />}
        <div className="writing-meta">
            <details><summary>Форматирование</summary>
                <p>Начните строку с «## » для подзаголовка или «- » для списка. Выделите код обратными кавычками, например `main.py`</p>
            </details>
            <span>{value.length} / 1000</span>
        </div>
    </div>
}

export type Stage = { key: number, id?: number, name: string, description: string, points: string }

export function StagePanel({stage, index, count, open, toggle, move, update}: {
    stage: Stage, index: number, count: number, open: boolean, toggle: () => void,
    move: (offset: number) => void, update: (patch: Partial<Stage>) => void
}) {
    const points = Number(stage.points)
    return <section className="stage" data-open={open}>
        <button className="stage-head" aria-expanded={open} onClick={toggle}>
            <span>{index + 1}</span>
            <strong>{stage.name.trim() || 'Новый этап'}</strong>
            <span>{Number.isInteger(points) && points >= 1 && points <= 100 ? points + ' б.' : '—'}</span>
            <Icon path={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} />
        </button>
        {open && <div className="stage-body">
            <div className="stage-line">
                <label>Название этапа<input id="stage-name" maxLength={30} placeholder="Например, модель данных"
                    value={stage.name} onChange={e => update({name:e.target.value})}/></label>
                <label>Баллы<input id="stage-points" type="number" inputMode="numeric" min="1" max="100"
                    value={stage.points} onChange={e => update({points:e.target.value})}/></label>
            </div>
            <WritingField label="Задание" value={stage.description} rows={6}
                placeholder="Что сделать, как проверить результат и что отправить на проверку"
                onChange={description => update({description})} />
            <div className="stage-tools">
                <button aria-label="Выше" title="Переместить выше" disabled={!index} onClick={() => move(-1)}><Icon path="M12 20V4m-7 7 7-7 7 7"/></button>
                <button aria-label="Ниже" title="Переместить ниже" disabled={index === count-1} onClick={() => move(1)}><Icon path="M12 4v16m-7-7 7 7 7-7"/></button>
                <button aria-label="Удалить этап" title="Удалить этап" onClick={() => move(0)}><Icon path="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></button>
                <button className="subtle" onClick={toggle}>Свернуть</button>
            </div>
        </div>}
    </section>
}
