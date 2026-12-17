import { useContext, useEffect, useState } from 'react'
import { Context } from '../main'
import { observer } from 'mobx-react-lite'
import Manage from '../components/Manage'
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom'
import { Button, Snackbar } from '@mui/material'
import ApiService from '../services/ApiService'
import { CheckPointItem, ProjectItem } from '../models/types'
import { Icon, sectionOf, sections } from '../components/Header'
import { Company, Cover } from '../components/ProjectCard'
import PageSkeleton from '../components/PageSkeleton'
import { Text, Example } from '../components/Guide'
import { mediaPath } from '../http'
import './Project.css'

export default function Project() {
    const { projectId } = useParams()
    return <ProjectDetails key={projectId} id={Number(projectId)} />
}

const ProjectDetails = observer(function ProjectDetails({id}: {id: number}) {
    const navigate = useNavigate()
    const editor = useContext(Context).store.profile?.can_manage_projects
    const { search } = useLocation()
    const section = sections[sectionOf(search)]
    const [steps, setSteps] = useState<CheckPointItem[]>()
    const [project, setProject] = useState<ProjectItem>()
    const [stepVersion, setStepVersion] = useState<number>()
    const [error, setError] = useState(false)
    const [stepError, setStepError] = useState(false)
    const [attempt, retry] = useState(0)
    const [sending, setSending] = useState(false)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let live = true
        ApiService.getProjectById(id).then(({data}) => { if (live) setProject(data) })
            .catch(() => { if (live) setError(true) })
        return () => { live = false }
    }, [id])

    useEffect(() => {
        let live = true
        ApiService.getCheckPointsByProjectId(id).then(({data,headers}) => {
            if (live) {
                setStepVersion(Number(headers['x-project-version']))
                setSteps(data)
            }
        }).catch(() => { if (live) setStepError(true) })
        return () => { live = false }
    }, [id, attempt])

    async function toggle() {
        if (sending || !project) return
        setSending(true)
        setFailed(false)
        try {
            await (project.in_progress ? ApiService.deleteProjectExecution : ApiService.postProjectExecution)(project.id)
            if (!project.in_progress && next) navigate(String(next.id) + search)
            else setProject({...project, in_progress: false})
        } catch { setFailed(true) }
        finally { setSending(false) }
    }

    const back = <Link className="back" to={search ? "/projects"+search : section.to}><Icon path="M20 12H4l7-7m-7 7 7 7"/>{section.label}</Link>
    if (error) return <main className="detail">{back}<div role="alert">Не удалось загрузить проект. <button onClick={() => location.reload()}>Повторить</button></div></main>
    if (!project) return <PageSkeleton kind="detail" editor={editor} label="Загрузка проекта" />

    if (steps && stepVersion !== project.version) return <main className="detail">{back}
        <div role="alert">Проект изменился. <button onClick={() => location.reload()}>Обновить страницу</button></div>
    </main>
    const done = !!steps?.length && steps.every(point => point.is_done)
    const completed = steps?.filter(point => point.is_done).length ?? 0
    const next = steps?.find(point => !point.is_done && point.needs_revision)
        ?? steps?.find(point => !point.is_done && !point.submitted)
        ?? steps?.find(point => !point.is_done)
    const file = mediaPath(project.file)
    const site = project.company?.url?.startsWith('https://') && project.company.url
    const published = project.status === 'published'
    const active = published && project.in_progress && !done
    return <main className="detail">
        {back}
        <section className="panel project-intro">
            <Cover project={project} />
            <Company project={project} />
            <div className="project-heading">
                <h1>{project.name}</h1>
                {!stepError && (editor || published) && <div className="project-actions">
                    {editor && (!steps ? <span className="soft-line edit-slot" /> :
                        <Manage project={project} steps={steps} />)}
                    {published && (!steps ? <span className="soft-line start-slot" /> :
                        done ? <span className="tag">Все этапы пройдены</span> :
                        active && next && sending ? <Button disabled>Продолжить</Button> :
                        active && next ? <Link className="primary" to={String(next.id) + search}>Продолжить</Link> :
                        !active && next && <Button variant="contained" onClick={toggle} disabled={sending} aria-busy={sending}>
                            {sending ? 'Отправляем…' : 'Начать проект'}
                        </Button>)}
                </div>}
            </div>
            {stepError ? <div role="alert">Не удалось загрузить этапы. <button onClick={() => {setStepError(false); retry(n => n+1)}}>Повторить</button></div> :
                active && <div className="progress-block">
                    <div>
                        {steps ? <span>Пройдено этапов — {completed} из {steps.length}</span> : <span className="soft-line" />}
                        <progress aria-label="Пройдено этапов" max={steps?.length || 1} value={completed} />
                    </div>
                    <Button className="remove-project" variant="outlined" onClick={toggle} disabled={!steps || sending} aria-busy={sending}>
                        {sending ? 'Отправляем…' : 'Убрать из работы'}
                    </Button>
                </div>}
        </section>
        <section className="panel">
            <div className="project-section-heading"><h2>Описание</h2>
                {file && <a href={file} download><Icon path="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>Скачать материалы</a>}
            </div>
            <Text value={project.description} />
            {project.examples?.filter(e => e.primary).map(e => <Example key={e.id} example={e} />)}
        </section>
        {!stepError && <section className="panel project-steps"><h2>Этапы проекта</h2>
            {!steps ? <PageSkeleton kind="steps" label="Загрузка этапов" /> : steps.length ? steps.map((step,i) =>
                <Link className="row" key={step.id} to={String(step.id) + search} aria-current={active && next === step ? 'step' : undefined}>
                    <span className="number" aria-label={step.is_done ? 'Пройден' : undefined}>{step.is_done ? '✓' : i+1}</span>
                    <span>{step.name}
                        {step.submitted && !step.is_done && <small className="step-note">{step.needs_revision ? 'Нужна доработка' : 'На проверке'}</small>}
                    </span>
                    <span className="project-points">{step.points} б.</span>
                    <Icon path="m9 6 6 6-6 6" />
                </Link>) : <p>Этапы пока не добавлены</p>}
        </section>}
        {project.code_structure && <section className="panel"><h2>Структура кода</h2><Text value={project.code_structure} /></section>}
        {project.assessment_criteria && <section className="panel"><h2>Критерии оценивания</h2>
            <Text value={project.assessment_criteria} scale={!!project.examples?.length} />
        </section>}
        {(project.company?.description || site) && <section className="panel">
            <div className="project-section-heading"><h2>О компании</h2>
                {site && <a href={site} rel="noreferrer" target="_blank">Сайт компании<Icon path="M6 18 18 6M6 6h12v12" /></a>}
            </div>
            {project.company.description && <Text value={project.company.description} />}
        </section>}
        <Snackbar sx={{ bottom: { xs: "calc(82px + env(safe-area-inset-bottom))", md: 24 } }} open={failed} message="Не удалось изменить статус проекта" onClose={() => setFailed(false)} autoHideDuration={3500} />
    </main>
})
