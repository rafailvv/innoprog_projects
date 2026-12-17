import { useContext, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Snackbar } from '@mui/material'
import { Context } from '../main'
import { Example, Text } from '../components/Guide'
import PageSkeleton from '../components/PageSkeleton'
import { CheckPointItem, ProjectItem, SubmissionItem } from '../models/types'
import ApiService from '../services/ApiService'
import { Icon } from '../components/Header'
import PaperSubmission from '../components/PaperSubmission'
import SubmissionDialog from '../components/SubmissionDialog'
import { mediaPath } from '../http'
import '../components/Work.css'

export default function CheckPoint() {
    const {projectId,checkPointId} = useParams()
    return <Stage key={projectId+'/'+checkPointId} projectId={Number(projectId)} id={Number(checkPointId)} />
}

function Stage({projectId,id}: {projectId:number,id:number}) {
    const {search} = useLocation()
    const {profile} = useContext(Context).store
    const official = !!(profile?.teacher || profile?.can_manage_projects)
    const [project,setProject] = useState<ProjectItem>()
    const [steps,setSteps] = useState<CheckPointItem[]>()
    const [failed,fail] = useState(false)
    const [mine,own] = useState<SubmissionItem[]>()
    const [others,external] = useState<SubmissionItem[]>()
    const [community,tab] = useState(false)
    const [open,show] = useState(false)
    const [notice,notify] = useState('')
    const [version,reload] = useState(0)
    const [error,setError] = useState(false)
    const [loading,loadingList] = useState(true)
    const [busy,lock] = useState(false)

    useEffect(()=>{
        let live = true
        Promise.all([ApiService.getProjectById(projectId),ApiService.getCheckPointsByProjectId(projectId)])
            .then(([item,points])=>{
                if (!live) return
                if (Number(points.headers['x-project-version']) !== item.data.version || !points.data.some(s=>s.id===id)) {
                    fail(true)
                    return
                }
                setProject(item.data)
                setSteps(points.data)
            }).catch(()=>{if(live) fail(true)})
        return ()=>{live=false}
    },[projectId,id])

    function refresh(message?:string) {
        if (message) notify(message)
        loadingList(true)
        setError(false)
        reload(n=>n+1)
    }
    useEffect(()=>{
        let live = true
        ApiService.getSubmissionsByCheckPointId(id).then(({data})=>{
            if (!live) return
            own(data.user_submissions)
            external(data.other_submissions)
        }).catch(()=>{if(live) setError(true)}).finally(()=>{if(live) loadingList(false)})
        return ()=>{live=false}
    },[id,version])

    const base = '/projects/'+projectId
    if (failed) return <main className="detail"><Link className="back" to={base+search}>← К проекту</Link>
        <div role="alert">Не удалось загрузить этап. <button onClick={()=>location.reload()}>Повторить</button></div></main>
    if (!project || !steps) return <PageSkeleton kind="checkpoint"/>
    const index = steps.findIndex(s=>s.id===id)
    const step = steps[index]
    const passed = mine ? mine.some(s=>s.accepted) : step.is_done
    const current = mine?.find(s=>s.is_visible)
    const list = community ? others : mine
    const file = mediaPath(project.file)
    const canSend = project.status==='published'
    const completed = steps.filter(s=>s.id===id ? passed : s.is_done).length
    return <main className="detail student">
        <Link className="back" to={base+search}><Icon path="M20 12H4l7-7m-7 7 7 7"/>{project.name}</Link>
        <section className="panel">
            <div className="step-info"><span className="tag">Этап {index+1} из {steps.length}</span>
                <span>Баллы за этап — {step.points}</span>
                {passed && <span className="work-status" data-level="easy">Пройден</span>}
                <button className="jump-work light-action" onClick={()=>document.getElementById('work')?.focus()}>К решениям ↓</button>
            </div>
            <div className="stage-track" aria-label="Этапы проекта">
                {steps.map((s,i)=><Link key={s.id} to={base+'/'+s.id+search} title={s.name}
                    aria-label={'Этап '+(i+1)+'. '+s.name} aria-current={id===s.id ? 'step':undefined}
                    data-done={s.id===id ? passed : s.is_done}>{(s.id===id ? passed:s.is_done) ? '✓' : i+1}</Link>)}
            </div>
            <h1>{step.name}</h1>
            <Text value={step.description}/>
            {project.examples?.filter(e=>e.checkpoint===step.id).map(e=><Example key={e.id} example={e}/>)}
            <div className="stage-extra">
                {file && <a className="light-action" href={file} download><Icon path="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>Скачать материалы</a>}
                <details><summary>Как получить зачёт</summary>
                    <p>Получите 4 или 5 от преподавателя или редактора. Оценки участников не влияют на зачёт</p>
                    <Text value={project.assessment_criteria}/>
                </details>
            </div>
        </section>
        <section id="work" tabIndex={-1} className="panel work-panel">
            <div className="work-heading"><h2>Решения</h2>
                <button className="light-action" disabled={loading || busy} onClick={()=>refresh()}>
                    <Icon path="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/>{loading ? 'Загрузка…':'Обновить'}
                </button>
            </div>
            <div className="segments">
                <button aria-pressed={!community} onClick={()=>tab(false)}>Мои · {mine?.length ?? '–'}</button>
                <button aria-pressed={community} onClick={()=>tab(true)}>Участники · {others?.length ?? '–'}</button>
            </div>
            {error && <div role="alert">Не удалось обновить решения. <button onClick={()=>refresh()}>Повторить</button></div>}
            {!list && !error && <PageSkeleton kind="solutions"/>}
            {list && <>
                {!community && <div className="send-line">
                    <div><strong>{passed ? 'Этап пройден' : current?.reviewed ? 'Исправьте решение' : current ? 'Решение на проверке' : 'Ваше решение'}</strong>
                        <p>{!canSend ? 'Приём решений закрыт' : passed ? 'Пройдено этапов — '+completed+' из '+steps.length :
                            current?.reviewed ? 'Откройте комментарии и отправьте новую версию' :
                            current ? 'Результат появится в комментариях к работе' : 'Прикрепите файл или ссылку на код'}</p>
                    </div>
                    {canSend && <button className={(current && !current.reviewed) || passed ? 'subtle':'accent'} disabled={busy || loading || error}
                        onClick={()=>show(true)}>{current ? 'Новая версия' : 'Отправить решение'}</button>}
                </div>}
                {community && !list.length && <p>{official ? 'Нет открытых решений для проверки':'Здесь появятся доступные работы участников'}</p>}
                {list.map(s=><PaperSubmission key={s.id} value={s} refresh={refresh} external={community} official={official}
                    busy={busy || loading || error} lock={lock} canOpen={!current}/>)}
            </>}
        </section>
        <nav className="work-nav" aria-label="Переход между этапами">
            <Link className="subtle" to={index ? base+'/'+steps[index-1].id+search : base+search}>{index ? '← Назад':'К проекту'}</Link>
            {completed===steps.length ? <Link className="accent" to="/projects?tab=done">Завершённые</Link> :
                index+1<steps.length ? <Link className="accent" to={base+'/'+steps[index+1].id+search}>Следующий этап →</Link> :
                <Link className="accent" to={base+search}>Все этапы</Link>}
        </nav>
        {open && <SubmissionDialog step={step} previous={current} onClose={saved=>{
            show(false)
            if (saved) {
                own(items=>[saved,...(items || []).map(s=>({...s,is_visible:false}))])
                refresh('Решение отправлено на проверку')
            }
        }}/>}
        <Snackbar open={!!notice} message={notice} autoHideDuration={2600} onClose={()=>notify('')}/>
    </main>
}
