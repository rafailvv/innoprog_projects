import { Dialog, DialogTitle } from '@mui/material'
import { isAxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'
import { FeedbackItem, SubmissionItem } from '../models/types'
import ApiService from '../services/ApiService'
import api from '../http'
import { Text } from './Guide'
import { WorkLinks, WorkTime } from './WorkInfo'

const grades = ['Выберите оценку','Результат не воспроизводится','Готовы отдельные части','Нужна доработка','Требования выполнены','Отличная работа']
type Detail = {submission:SubmissionItem, feedback:FeedbackItem[]}
type Props = {official:boolean, canAdvance?:boolean, onClose:(saved?:boolean,next?:boolean)=>void} &
    ({submission:SubmissionItem,queueId?:never} | {submission?:never,queueId:number})

export default function FeedbackDialog({onClose, submission, official, queueId, canAdvance}: Props) {
    const [comment,write] = useState('')
    const [grade,select] = useState(0)
    const [error,fail] = useState('')
    const [sending,setSending] = useState<'one'|'next'>()
    const [detail,setDetail] = useState<Detail>()
    const [retry,reload] = useState(0)
    const [stale,expired] = useState(false)
    const form = useRef<HTMLDivElement>(null)
    const path = '/feedback/'+queueId+'/?detail=queue'
    useEffect(() => {
        let active = true
        const request = submission ?
            ApiService.getFeedbacksBySubmissionId(submission.id).then(({data})=>({submission,feedback:data})) :
            api.get<Detail>(path,{timeout:15000}).then(({data})=>data)
        request.then(data=>{if(active) setDetail(data)}).catch(e=>{
            if (active) fail(isAxiosError(e) && e.response?.status===404 ?
                'Работа больше недоступна' : 'Не удалось загрузить работу')
        })
        return ()=>{active=false}
    },[submission,path,retry])

    useEffect(()=>{
        const viewport = window.visualViewport
        const container = form.current?.closest<HTMLElement>('.MuiDialog-container')
        if (!viewport || !container) return
        const fit = ()=>{
            if (window.innerWidth>650 || viewport.scale!==1) {
                container.style.height=''
                container.style.transform=''
                return
            }
            container.style.height=viewport.height+'px'
            container.style.transform='translateY('+viewport.offsetTop+'px)'
        }
        fit()
        viewport.addEventListener('resize',fit)
        viewport.addEventListener('scroll',fit)
        return ()=>{
            viewport.removeEventListener('resize',fit)
            viewport.removeEventListener('scroll',fit)
        }
    },[])
    function close() {
        if (!sending && (!comment.trim() || window.confirm('Закрыть без отправки комментария?'))) onClose()
    }
    const work = detail?.submission
    const canGrade = work && !work.reviewed_by_me && !(queueId && work.reviewed)
    async function send(next=false) {
        if (!canGrade || sending || stale || !grade || !comment.trim()) return
        fail('')
        setSending(next?'next':'one')
        try {
            const payload = {comment:comment.trim(),grade}
            if (queueId) await api.post(path,payload,{timeout:20000})
            else await ApiService.postFeedbackBySubmissionId(work.id,payload)
            onClose(true,next)
        } catch(e) {
            const status = isAxiosError(e) ? e.response?.status : undefined
            if (status===409 || status===404 || status===403) {
                expired(true)
                fail(status===409 ? 'Другой проверяющий уже оценил решение. Ваш комментарий не отправлен' :
                    'Эта версия больше недоступна. Ваш комментарий не отправлен')
            } else fail('Не удалось подтвердить отправку. Проверьте соединение и повторите попытку')
            setSending(undefined)
        }
    }
    const disabled = !!sending || !grade || !comment.trim() || stale
    const author = work && [work.user.first_name,work.user.last_name].filter(Boolean).join(' ')
    return <Dialog open className="work-dialog grading" onClose={close} aria-labelledby="review-heading">
        <DialogTitle id="review-heading">{official ? 'Проверка решения' : 'Отзыв о решении'}
            <button className="dialog-close" disabled={!!sending} aria-label="Закрыть" onClick={close}>×</button>
        </DialogTitle>
        <div className="work-form" ref={form}>
            {!detail && !error && <div role="status" className="grade-loading"><span className="soft-line"/><span className="soft-line"/></div>}
            {work && <div className="grade-context">
                <small>{work.checkpoint.project.name}{work.name && work.name!==work.checkpoint.name && ' · '+work.checkpoint.name}</small>
                <strong>{work.name || work.checkpoint.name}</strong>
                <span>{author || 'Участник'} · <WorkTime date={work.date_time}/></span>
                <WorkLinks work={work}/>
                <details><summary>Задание и критерии</summary>
                    <Text value={work.checkpoint.description}/>
                    {work.checkpoint.project.assessment_criteria && <>
                        <h3>Критерии оценивания</h3>
                        <Text value={work.checkpoint.project.assessment_criteria}/>
                    </>}
                </details>
            </div>}
            {detail?.feedback.map(r=><article className="past-review" key={r.id}>
                <strong>{[r.user.first_name,r.user.last_name].filter(Boolean).join(' ') || 'Участник'} · {r.grade} из 5</strong>
                <small>{r.editor_review ? 'Редактор' : r.user.teacher ? 'Преподаватель' : 'Участник'} · <WorkTime date={r.date_time}/></small>
                <p>{r.comment}</p>
            </article>)}
            {canGrade && <section className="grade-fields">
                <strong>{official ? 'Оценка за решение' : 'Оценка участника'}</strong>
                <div className="grade-options">{[1,2,3,4,5].map(n=>
                    <button className="subtle" key={n} aria-label={'Оценка '+n} aria-pressed={grade===n}
                        disabled={!!sending || stale} onClick={()=>select(n)}>{n}</button>)}</div>
                <p className="grade-hint" aria-live="polite">{grades[grade]}{official && grade>0 && !work.accepted ?
                    (grade>=4 ? ' · Этап будет зачтён' : ' · Этап не зачтён') : ''}</p>
                <label>Комментарий<textarea rows={5} disabled={!!sending} readOnly={stale} maxLength={2000}
                    placeholder="Что получилось, что исправить и как это проверить" value={comment} onChange={e=>write(e.target.value)}/></label>
                <small>{official ? 'Для зачёта нужна оценка 4 или 5' : 'Ваш отзыв не влияет на зачёт'} · {comment.length} / 2000</small>
            </section>}
        </div>
        {error && <div role="alert">{error} {!detail &&
            <button onClick={()=>{fail('');reload(n=>n+1)}}>Повторить</button>}</div>}
        <div className="work-footer">
            {canGrade && canAdvance && !stale ?
                <button disabled={disabled} aria-busy={sending==='one'} className="subtle" onClick={()=>send()}>Отправить</button> :
                <button disabled={!!sending} className="subtle" onClick={close}>Закрыть</button>}
            {canGrade && !stale && <button disabled={disabled} aria-busy={!!sending && (!canAdvance || sending==='next')}
                className="accent" onClick={()=>send(!!canAdvance)}>{sending==='next' || (!canAdvance && sending) ? 'Отправляем…' :
                    canAdvance ? 'Отправить и далее' : 'Отправить'}</button>}
        </div>
    </Dialog>
}
