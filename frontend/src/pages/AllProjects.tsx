import { CatalogLevels } from '../components/Levels'
import { useContext } from 'react'
import { Context } from '../main'
import { observer } from 'mobx-react-lite'
import Manage from '../components/Manage'
import { useEffect, useState } from 'react'
import api from '../http'
import { Link, useLocation } from 'react-router-dom'
import ApiService from '../services/ApiService'
import { ProjectItem } from '../models/types'
import ProjectGrid from '../components/ProjectGrid'
import PageSkeleton from '../components/PageSkeleton'
import { sectionOf } from '../components/Header'
import folder from '../assets/folder.svg'
import workspace from '../assets/workspace.svg'

const tabs = [
    { title: 'Каталог проектов', caption: 'Выбирайте задачи от компаний, создавайте решения и получайте обратную связь.', empty: 'В каталоге пока нет проектов', hint: 'Здесь появятся первые задачи от компаний.', load: ApiService.getProjects },
    { title: 'В процессе', caption: 'Возвращайтесь к начатым проектам и отслеживайте выполнение этапов.', empty: 'Нет проектов в работе', hint: 'Выберите проект в каталоге и нажмите «Начать проект».', load: ApiService.getInProgressProjects },
    { title: 'Завершённые проекты', caption: 'Здесь собраны проекты, в которых вы прошли все этапы.', empty: 'Пока нет завершённых проектов', hint: 'Когда все этапы будут зачтены, проект появится здесь.', load: ApiService.getDoneProjects },
    { empty: 'Нет черновиков', hint: 'Здесь видны проекты, которые ещё готовятся к публикации.', load: () => api.get<ProjectItem[]>('/project/draft/') },
    { empty: 'Архив пуст', hint: 'Сюда можно перенести проекты, которые больше не принимают решения.', load: () => api.get<ProjectItem[]>('/project/archived/') },
]

export function Banner() {
    const tab = tabs[sectionOf(useLocation().search)]
    return <section className="hero">
        <div><h1>{tab.title}</h1><p>{tab.caption}</p></div>
        <img src={workspace} alt="" />
    </section>
}

function AllProjects() {
    const editor = useContext(Context).store.profile?.can_manage_projects
    const search = useLocation().search
    const section = sectionOf(search)
    const view = new URLSearchParams(search).get('view')
    const index = editor && !section ? (view === 'draft' ? 3 : view === 'archived' ? 4 : 0) : section
    const tab = tabs[index]
    const [lists, setLists] = useState<Record<number, ProjectItem[] | null>>({})
    const list = lists[index]
    useEffect(() => {
        if (list !== undefined) return
        let live = true
        const update = (value: ProjectItem[] | null) => {
            if (live) setLists(prev => ({ ...prev, [index]: value }))
        }
        tab.load().then(({data}) => update(data)).catch(() => update(null))
        return () => { live = false }
    }, [index, list, tab])

    function content(rows: ProjectItem[]) {
        return list === undefined ? <PageSkeleton label="Загрузка проектов" /> :
            list === null ? <div role="alert">Не удалось загрузить проекты. <button onClick={() => setLists({})}>Повторить</button></div> :
            rows.length ? <ProjectGrid projects={rows} /> :
            <section key={index} className="empty panel" role="status">
                <img src={folder} alt="" />
                <h2>{tab.empty}</h2><p>{editor && index === 0 ? 'Добавьте первый проект. До публикации его увидят только редакторы.' : tab.hint}</p>
                {section !== 0 && <Link className="primary" to="/projects">Перейти в каталог</Link>}
            </section>
    }

    return <><main>
        <Banner />
        {editor && !section && <Manage filter={index} refresh={() => setLists({})} />}
        {index === 0 ? <CatalogLevels projects={list}>{content}</CatalogLevels> : content(list ?? [])}
    </main></>
}

export default observer(AllProjects)
