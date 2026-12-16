import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckPointItem, ProjectItem } from '../models/types'
import { Icon } from './Header'

const Editor = lazy(() => import('./Editor'))
const destinations = { published:'/projects', draft:'/projects?view=draft', archived:'/projects?view=archived' }

export default function Manage({ project, steps, filter, refresh }: {
    project?: ProjectItem, steps?: CheckPointItem[], filter?: number, refresh?: () => void
}) {
    const navigate = useNavigate()
    const [mode, open] = useState<'project'|'companies'>()
    return <div className="manage">
        {!project && <div className="segments">
            {(['published','draft','archived'] as const).map((key,i) =>
                <Link key={key} aria-current={filter === [0,3,4][i] ? 'page' : undefined}
                    to={destinations[key]}>{['В каталоге','Черновики','Архив'][i]}</Link>)}
        </div>}
        <div className="actions">
            {!project && <button className="subtle" onClick={() => open('companies')}>
                <Icon path="M3 21V4h11v17M14 9h7v12H2M7 8h3M7 12h3M7 16h3"/>Компании</button>}
            <button aria-label={project ? 'Редактировать проект' : undefined} title={project ? 'Редактировать проект' : undefined} className={project ? 'subtle' : 'accent'} onClick={() => open('project')}>
                <Icon path={project ? 'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4' : 'M12 4v16M4 12h16'}/>
                {project ? <span>Редактировать</span> : 'Добавить проект'}
            </button>
        </div>
        {mode && <Suspense fallback={<span role="status">Открываем…</span>}>
            <Editor companiesOnly={mode === 'companies'} project={project} steps={steps}
                close={() => open(undefined)} refresh={refresh} saved={status => {
                    open(undefined)
                    refresh?.()
                    navigate(destinations[status])
                }} />
        </Suspense>}
    </div>
}
