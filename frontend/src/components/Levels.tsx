import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Difficulty, ProjectItem } from '../models/types'

const levels = [
    { key: Difficulty.easy, label: 'Лёгкий', plural: 'Лёгкие' },
    { key: Difficulty.medium, label: 'Средний', plural: 'Средние' },
    { key: Difficulty.hard, label: 'Сложный', plural: 'Сложные' },
]

export function LevelBadge({ value }: { value: Difficulty }) {
    return <span className="tag difficulty" data-level={value}>
        {levels.find(level => level.key === value)?.label}
    </span>
}

export function CatalogLevels({ projects, children }: {
    projects?: ProjectItem[] | null
    children: (rows: ProjectItem[]) => React.ReactNode
}) {
    const catalog = useRef<HTMLDivElement>(null)
    const [params, setParams] = useSearchParams()
    const active = levels.find(level => level.key === params.get('level'))?.key
    function choose(level?: Difficulty) {
        // Keep enough document height for scrollY when several rows shrink to one.
        if (catalog.current) {
            const top = catalog.current.getBoundingClientRect().top
            catalog.current.style.minHeight = window.scrollY ? `calc(100dvh - ${Math.floor(top)}px)` : ''
        }
        const next = new URLSearchParams(params)
        if (level) next.set('level', level)
        else next.delete('level')
        setParams(next, {replace:true})
    }
    const groups = levels.map(level => ({
        ...level, rows: projects?.filter(project => project.difficulty === level.key) ?? [],
    }))
    const visible = groups.flatMap(group => !active || active === group.key ? group.rows : [])
    return <div ref={catalog}>
        <div className="levels" role="group" aria-label="Сложность проекта">
            <button aria-pressed={!active} onClick={() => choose()}>Все <span>{projects?.length ?? '–'}</span></button>
            {groups.map(group =>
                <button key={group.key} data-level={group.key} aria-pressed={active === group.key}
                    onClick={() => choose(group.key)}>
                    {group.plural} <span>{projects ? group.rows.length : '–'}</span>
                </button>)}
        </div>
        {projects && projects.length > 0 && !visible.length ?
            <section className="panel empty" role="status">
                <h2>Пока нет проектов этого уровня</h2>
                <button className="primary" onClick={() => choose()}>Показать все</button>
            </section> : children(visible)}
    </div>
}
