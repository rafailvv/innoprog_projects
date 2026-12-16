import { useContext } from 'react'
import { Context } from '../main'
import { observer } from 'mobx-react-lite'
import Manage from '../components/Manage'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Button, Snackbar } from '@mui/material'
import ApiService from '../services/ApiService'
import { CheckPointItem, ProjectItem } from '../models/types'
import { Icon, sectionOf, sections } from '../components/Header'
import { Company, Cover } from '../components/ProjectCard'
import PageSkeleton from '../components/PageSkeleton'
import { mediaPath } from '../http'

function Project() {
    const editor = useContext(Context).store.profile?.can_manage_projects
    const { projectId } = useParams()
    const { search } = useLocation()
    const section = sections[sectionOf(search)]
    const [steps, setSteps] = useState<CheckPointItem[]>()
    const [project, setProject] = useState<ProjectItem>()
    const [stepVersion, setStepVersion] = useState<number>()
    const [error, setError] = useState(false)
    const [sending, setSending] = useState(false)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let live = true
        setSteps(undefined)
        setProject(undefined)
        setError(false)
        const fail = () => { if (live) setError(true) }
        ApiService.getProjectById(Number(projectId)).then(({data}) => { if (live) setProject(data) }).catch(fail)
        ApiService.getCheckPointsByProjectId(Number(projectId)).then(({data,headers}) => {
            if (live) {
                setStepVersion(Number(headers['x-project-version']))
                setSteps(data)
            }
        }).catch(fail)
        return () => { live = false }
    }, [projectId])

    async function toggle() {
        if (sending || !project) return
        setSending(true)
        setFailed(false)
        try {
            await (project.in_progress ? ApiService.deleteProjectExecution : ApiService.postProjectExecution)(project.id)
            setProject({...project, in_progress: !project.in_progress})
        } catch { setFailed(true) }
        finally { setSending(false) }
    }

    if (!project && !error) return <PageSkeleton kind="detail" />
    const done = !!steps?.length && steps.every(point => point.is_done)
    const completed = steps?.filter(point => point.is_done).length ?? 0
    const next = steps?.find(point => !point.is_done)
    const file = mediaPath(project?.file)
    return <><main className="detail">
        <Link className="back" to={search ? "/projects"+search : section.to}><Icon path="M20 12H4l7-7m-7 7 7 7"/>{section.label}</Link>
        {error ? <div role="alert">Не удалось загрузить проект. <button onClick={() => location.reload()}>Повторить</button></div> :
            !project ? null : <>
                <section className="panel">
                    <Cover project={project} />
                    <Company project={project} />
                    <h1>{project.name}</h1>
                    {editor && steps && (stepVersion === project.version ? <Manage project={project} steps={steps} /> :
                        <button className="subtle" onClick={() => location.reload()}>Проект изменился. Обновить</button>)}
                    {project.status === 'published' && project.in_progress && next && steps && <div className="progress-block">
                        <span>Пройдено этапов — {completed} из {steps.length}</span>
                        <progress aria-label="Этапы проекта" max={steps.length} value={completed} />
                        <Link className="primary" to={String(next.id) + search}>Продолжить проект</Link>
                    </div>}
                    {project.status !== 'published' ? null : done ? <span className="tag">Все этапы пройдены</span> :
                        <Button className={project.in_progress && next ? "remove-project" : undefined} variant={project.in_progress ? 'outlined' : 'contained'} onClick={toggle} disabled={!steps || sending} aria-busy={sending}>
                            {sending ? 'Отправляем…' : project.in_progress ? 'Убрать из работы' : 'Начать проект'}
                        </Button>}
                </section>
                <section className="panel"><h2>Описание</h2><p>{project.description}</p>
                    {project.company?.url?.startsWith('https://') && <p><a href={project.company.url} rel="noreferrer" target="_blank">Сайт компании ↗</a></p>}
                    {file && <a href={file} download>Скачать материалы</a>}
                </section>
                <section className="panel"><h2>Этапы проекта</h2>
                    {!steps ? <PageSkeleton kind="solutions" /> : steps.length ? steps.map((step,i) =>
                        <Link className="row" key={step.id} to={String(step.id) + search}>
                            <span className="number">{step.is_done ? '✓' : i+1}</span>{step.name}<Icon path="m9 6 6 6-6 6" />
                        </Link>) : <p>Этапы пока не добавлены.</p>}
                </section>
                {([['Структура кода',project.code_structure],['Критерии оценивания',project.assessment_criteria],['О компании',project.company?.description]]).map(([title,text]) =>
                    text && <section key={title} className="panel"><h2>{title}</h2><p>{text}</p></section>)}
            </>}
        <Snackbar open={failed} message="Не удалось изменить статус проекта" onClose={() => setFailed(false)} autoHideDuration={3500} />
    </main></>
}

export default observer(Project)
