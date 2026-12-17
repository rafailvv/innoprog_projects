import { SubmissionItem } from '../models/types'
import { mediaPath } from '../http'
import { Icon } from './Header'
import './Work.css'

export function WorkStatus({work}: {work:SubmissionItem}) {
    const status = work.accepted ? 'Принято' : work.reviewed ? 'Нужна доработка' :
        work.is_visible ? 'На проверке' : 'Скрыто'
    return <span className="work-status" data-level={work.accepted ? 'easy' : work.reviewed ? 'medium' : undefined}>{status}</span>
}

export function WorkTime({date}: {date:string}) {
    return <time dateTime={date}>{new Date(date).toLocaleString('ru-RU', {
        day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'
    })}</time>
}

export function WorkLinks({work}: {work: SubmissionItem}) {
    const file = mediaPath(work.file)
    return <div className="work-links">
        {file && <a className="subtle" href={file} download><Icon path="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>Скачать файл</a>}
        {/^https?:\/\//i.test(work.github) && <a className="subtle" href={work.github} target="_blank" rel="noreferrer">Открыть код <Icon path="M6 18 18 6M6 6h12v12"/></a>}
    </div>
}
