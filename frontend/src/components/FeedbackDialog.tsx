import { Dialog, DialogTitle } from '@mui/material'
import { useEffect, useState } from 'react'
import { FeedbackItem, SubmissionItem } from '../models/types'
import ApiService from '../services/ApiService'
import { Text } from './Guide'
import { WorkLinks } from './WorkInfo'

const grades = ['Выберите оценку','Результат не воспроизводится','Готовы отдельные части','Нужна доработка','Требования выполнены','Отличная работа']

export default function FeedbackDialog({onClose, submission, official}: {
    submission:SubmissionItem, official:boolean, onClose:(saved?:boolean)=>void
}) {
    const [comment,write] = useState('')
    const [grade,select] = useState(0)
    const [failed,fail] = useState(false)
    const [sending,setSending] = useState(false)
    const [reviews,setReviews] = useState<FeedbackItem[]>()
    const [retry,reload] = useState(0)
    useEffect(() => {
        let active = true
        ApiService.getFeedbacksBySubmissionId(submission.id).then(({data})=>{
            if (active) setReviews(data)
        }).catch(()=>{if(active) fail(true)})
        return ()=>{active=false}
    },[submission.id,retry])
    function close() {
        if (!sending && (!comment.trim() || window.confirm('Закрыть без отправки комментария?'))) onClose()
    }
    async function send() {
        if (sending || !grade || !comment.trim()) return
        fail(false)
        setSending(true)
        try {
            await ApiService.postFeedbackBySubmissionId(submission.id,{comment:comment.trim(),grade})
            onClose(true)
        } catch { fail(true); setSending(false) }
    }
    return <Dialog open className="work-dialog" onClose={close} aria-labelledby="review-heading">
        <DialogTitle id="review-heading">{submission.name}
            <button className="dialog-close" disabled={sending} aria-label="Закрыть" onClick={close}>×</button>
        </DialogTitle>
        <div className="work-form">
            <WorkLinks work={submission}/>
            <details><summary>Задание этапа</summary><Text value={submission.checkpoint.description}/></details>
            {!reviews && !failed && <div role="status">Загружаем отзывы…</div>}
            {reviews?.map(r=><article className="past-review" key={r.id}>
                <strong>{r.user.first_name || 'Участник'} · {r.grade} из 5</strong><p>{r.comment}</p>
            </article>)}
            {reviews && !submission.reviewed_by_me && <>
                <strong>{official ? 'Оценка за решение' : 'Оценка участника'}</strong>
                <div className="grade-options">{[1,2,3,4,5].map(n=>
                    <button className="subtle" key={n} aria-label={'Оценка '+n} aria-pressed={grade===n}
                        disabled={sending} onClick={()=>select(n)}>{n}</button>)}</div>
                <p aria-live="polite">{grades[grade]}</p>
                <label>Комментарий<textarea rows={4} disabled={sending} maxLength={2000}
                    placeholder="Что получилось, что исправить и как это проверить" value={comment} onChange={e=>write(e.target.value)}/></label>
                <small>{official ? 'Оценка 4 или 5 засчитывает этап' : 'Ваш отзыв не влияет на зачёт этапа'} · {comment.length} / 2000</small>
            </>}
        </div>
        {failed && <div role="alert">{reviews ? 'Не удалось сохранить отзыв. Проверьте, открыто ли решение и не оставляли ли вы отзыв раньше' :
            <button onClick={()=>{fail(false);reload(n=>n+1)}}>Загрузить отзывы ещё раз</button>}</div>}
        <div className="work-footer">
            <button disabled={sending} className="subtle" onClick={close}>Закрыть</button>
            {reviews && !submission.reviewed_by_me && <button disabled={sending || !grade || !comment.trim()} aria-busy={sending} className="accent" onClick={send}>{sending ? 'Отправляем…' : 'Отправить'}</button>}
        </div>
    </Dialog>
}
