import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import ApiService from '../services/ApiService'
import { SubmissionItem } from '../models/types'
import FeedbackDialog from './FeedbackDialog'
import { WorkStatus, WorkTime } from './WorkInfo'
import { Icon } from './Header'

export default function PaperSubmission({value, refresh, external, official, canOpen, busy, lock}: {
    value:SubmissionItem, refresh:(message?:string)=>void, external:boolean, official:boolean,
    canOpen:boolean, busy:boolean, lock:(value:boolean)=>void
}) {
    const [open, show] = useState(false)
    const [failed, fail] = useState(false)
    const { search } = useLocation()
    async function change() {
        if (busy) return
        lock(true)
        fail(false)
        try {
            await (value.is_visible ? ApiService.postSubmissionClose : ApiService.postSubmissionOpen)(value.id)
            refresh(value.is_visible ? 'Решение доступно только вам' : 'Решение открыто для проверки')
        } catch { fail(true) }
        finally { lock(false) }
    }
    const author = [value.user.first_name,value.user.last_name].filter(Boolean).join(' ') || 'Участник'
    const content = <>
        <span className="work-copy">
            <strong>{value.name || 'Решение'}</strong>
            <small>{external && author+' · '}<WorkTime date={value.date_time}/></small>
        </span>
        <span className="work-meta">
            <WorkStatus work={value}/>
            {!!value.review_count && <small>Средняя оценка {Number(value.avg_grade).toLocaleString('ru',{maximumFractionDigits:1})} / 5</small>}
        </span>
        <Icon path="m9 6 6 6-6 6"/>
    </>
    return <article className="attempt">
        {external ? <>
            <button className="work-row" onClick={()=>show(true)}>{content}</button>
            <button className="light-action" onClick={()=>show(true)}>{value.reviewed_by_me ? 'Ваш отзыв отправлен · Открыть' : official ? 'Проверить решение' : 'Оставить отзыв'}</button>
            {open && <FeedbackDialog submission={value} official={official} onClose={saved=>{
                show(false)
                if (saved) refresh('Отзыв отправлен')
            }}/>}
        </> : <>
            <Link className="work-row" to={String(value.id)+search}>{content}</Link>
            <div className="attempt-tools">
                <Link to={String(value.id)+search}>Комментарии · {value.review_count}</Link>
                {(value.is_visible || canOpen) ? <button disabled={busy} onClick={change}>
                    {value.is_visible ? 'Скрыть решение' : 'Открыть для проверки'}
                </button> : <small>Только для вас</small>}
            </div>
            {failed && <div role="alert">Не удалось изменить видимость. <button onClick={()=>refresh()}>Обновить список</button></div>}
        </>}
    </article>
}
