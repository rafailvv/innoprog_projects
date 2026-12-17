import { useParams, useLocation, useNavigate, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { FeedbackItem, SubmissionItem } from '../models/types'
import ApiService from '../services/ApiService'
import Feedback from '../components/Feedback'
import { WorkLinks, WorkStatus, WorkTime } from '../components/WorkInfo'
import PageSkeleton from '../components/PageSkeleton'
import SubmissionDialog from '../components/SubmissionDialog'

export default function Submission() {
    const {projectId,checkPointId,submissionId} = useParams()
    return <Review key={[projectId,checkPointId,submissionId].join('/')} project={Number(projectId)} step={Number(checkPointId)} id={Number(submissionId)}/>
}

function Review({project,step,id}: {project:number,step:number,id:number}) {
    const {search} = useLocation()
    const navigate = useNavigate()
    const [submission,setSubmission] = useState<SubmissionItem>()
    const [feedbacks,setFeedbacks] = useState<FeedbackItem[]>([])
    const [failed,fail] = useState(false)
    const [loading,load] = useState(true)
    const [version,reload] = useState(0)
    const [open,show] = useState(false)
    const path = '/projects/'+project+'/'+step
    useEffect(()=>{
        let live = true
        ApiService.getMyReview(id)
            .then(({data})=>{
                if (!live) return
                const current = data.submission
                if (current.checkpoint.id!==step || current.checkpoint.project.id!==project) throw Error()
                setSubmission(current)
                setFeedbacks(data.feedback)
            }).catch(()=>{if(live) fail(true)}).finally(()=>{if(live) load(false)})
        return ()=>{live=false}
    },[step,id,project,version])
    function refresh() {load(true);fail(false);reload(n=>n+1)}
    if (!submission && loading) return <PageSkeleton kind="comments"/>
    return <main className="detail student">
        <Link className="back" to={path+search}>← {submission?.checkpoint.name || 'К этапу'}</Link>
        {failed && <div role="alert">Не удалось загрузить решение. <button onClick={refresh}>Повторить</button></div>}
        {submission && <>
            <section className="panel">
                <div className="step-info"><WorkStatus work={submission}/><WorkTime date={submission.date_time}/>
                    {!submission.is_visible && <span>Только для вас</span>}
                </div>
                <h1>{submission.name || 'Решение'}</h1>
                <WorkLinks work={submission}/>
                <div className="send-line">
                    <div><strong>{submission.accepted ? 'Этап пройден' : submission.reviewed ? 'Посмотрите замечания' :
                        submission.is_visible ? 'Ожидаем оценку проверяющего':'Версия скрыта от проверяющих'}</strong>
                        <p>{feedbacks.length ? 'Средняя оценка всех отзывов — '+Number(submission.avg_grade).toLocaleString('ru',{maximumFractionDigits:1})+' из 5' :
                            'Для зачёта нужна оценка 4 или 5 от преподавателя или редактора'}</p>
                    </div>
                    {submission.accepted ? <Link className="accent" to={'/projects/'+project+search}>К проекту</Link> :
                        submission.is_visible && submission.checkpoint.project.status==='published' ?
                        <button className={submission.reviewed ? 'accent':'subtle'} disabled={loading || failed} onClick={()=>show(true)}>Новая версия</button> :
                        <Link className="subtle" to={path+search}>Все решения</Link>}
                </div>
            </section>
            <div className="work-heading"><h2>Комментарии · {feedbacks.length}</h2>
                <button className="light-action" disabled={loading} onClick={refresh}>{loading ? 'Загрузка…':'Обновить'}</button>
            </div>
            {!feedbacks.length && <p className="panel">{submission.is_visible ? 'Здесь появятся оценки и рекомендации после проверки' : 'У этой версии нет комментариев'}</p>}
            {feedbacks.map(value=><Feedback key={value.id} feedback={value}/>)}
            {open && <SubmissionDialog step={submission.checkpoint} previous={submission} onClose={saved=>{
                show(false)
                if (saved) navigate(path+'/'+saved.id+search)
            }}/>}
        </>}
    </main>
}
