import { useEffect, useRef, useState } from 'react'
import { Snackbar } from '@mui/material'
import api from '../http'
import { Icon } from '../components/Header'
import { WorkTime } from '../components/WorkInfo'
import FeedbackDialog from '../components/FeedbackDialog'
import './Reviews.css'

type Row = {
    id:number, name:string, project:string, step:string, author:string, date_time:string,
    passed:boolean, my_grade:number | null, has_file:boolean, has_link:boolean
}
type Queue = {
    items:Row[], pending:number, reviewed:number, projects:[number,string][], page:number, pages:number
}
const initial = {status:'pending', project:'', q:'', sort:'old', page:1}

export default function Reviews() {
    const [filters,set] = useState(initial)
    const [data,update] = useState<Queue>()
    const [failed,fail] = useState(false)
    const [loading,load] = useState(true)
    const [work,open] = useState<Row>()
    const [tick,reload] = useState(0)
    const [notice,notify] = useState('')
    const advance = useRef(false)
    const search = useRef('')
    const reviewed = filters.status === 'reviewed'
    const filtered = !!(filters.q || filters.project)
    function refresh() { load(true); reload(n=>n+1) }
    function filter(change:Partial<typeof filters>) {
        load(true)
        set(f=>({...f,page:1,...change}))
    }
    useEffect(()=>{
        const controller = new AbortController()
        const delay = search.current === filters.q ? 0 : 250
        const timer = setTimeout(()=>{
            search.current = filters.q
            api.get<Queue>('/reviews/', {params:filters,signal:controller.signal,timeout:15000})
                .then(({data:result})=>{
                    if (controller.signal.aborted) return
                    update(result)
                    fail(false)
                    if (advance.current && result.items.length) {
                        notify('')
                        open(result.items[0])
                    }
                }).catch(()=>{if(!controller.signal.aborted) fail(true)})
                .finally(()=>{
                    if (!controller.signal.aborted) {load(false);advance.current=false}
                })
        },delay)
        return ()=>{clearTimeout(timer);controller.abort()}
    },[filters,tick])
    useEffect(()=>{
        if (work || loading || failed) return
        const sync = ()=>{ if (!document.hidden) refresh() }
        const timer = setInterval(sync,60000)
        window.addEventListener('focus',sync)
        return ()=>{clearInterval(timer);window.removeEventListener('focus',sync)}
    },[work,loading,failed])
    return <main className="queue">
        <div className="queue-title">
            <h1>Проверка решений</h1>
            <button className="subtle" disabled={loading} onClick={refresh} aria-label="Обновить список">
                <Icon path="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/><span>Обновить</span>
            </button>
        </div>
        <section className="panel queue-panel">
            <div className="queue-top">
                <div className="segments">
                    <button aria-pressed={!reviewed} onClick={()=>filter({status:'pending'})}>Ждут проверки <b>{data?.pending ?? '…'}</b></button>
                    <button aria-pressed={reviewed} onClick={()=>filter({status:'reviewed'})}>Проверены <b>{data?.reviewed ?? '…'}</b></button>
                </div>
                {!reviewed && !!data?.items.length && !failed && <button className="accent first-review" disabled={loading}
                    onClick={()=>open(data.items[0])}>Начать проверку <Icon path="M4 12h16m-7-7 7 7-7 7"/></button>}
            </div>
            <div className="queue-filters">
                <label><Icon path="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6"/>
                    <input type="search" aria-label="Поиск решений" maxLength={100} placeholder="Ученик, проект или этап"
                        value={filters.q} onChange={e=>filter({q:e.target.value})}/></label>
                <select aria-label="Проект" value={filters.project} onChange={e=>filter({project:e.target.value})}>
                    <option value="">Все проекты</option>
                    {data?.projects.map(([id,name])=><option key={id} value={id}>{name}</option>)}
                    {filters.project && !data?.projects.some(([id])=>String(id)===filters.project) &&
                        <option value={filters.project}>Выбранный проект</option>}
                </select>
                {!reviewed && <select aria-label="Порядок проверки" value={filters.sort} onChange={e=>filter({sort:e.target.value})}>
                    <option value="old">Сначала ранние</option><option value="new">Сначала новые</option>
                </select>}
            </div>
            <div className="queue-list" aria-busy={loading}>
                {failed ? <div className="queue-empty" role="alert">Не удалось загрузить решения <button onClick={refresh}>Повторить</button></div> :
                !data ? [1,2,3].map(n=><div key={n} className="queue-row queue-placeholder" aria-hidden="true">
                    <span className="queue-person"><span className="portrait soft-line"/><span className="soft-line"/></span>
                    <span className="soft-line"/><span className="soft-line"/>
                </div>) :
                data.items.length ? data.items.map(item=>
                    <button className="queue-row" key={item.id} onClick={()=>open(item)} disabled={loading}>
                        <span className="queue-person">
                            <span className="portrait" aria-hidden="true">{item.author.split(' ').slice(0,2).map(s=>s[0]).join('')}</span>
                            <span><strong>{item.author}</strong><WorkTime date={item.date_time}/></span>
                        </span>
                        <span className="queue-task"><strong>{item.project}</strong>
                            <span>{item.step}{item.name && item.name!==item.step ? ' · '+item.name : ''}</span>
                        </span>
                        <span className="queue-action">
                            {reviewed ? <span className="work-status" data-level={item.passed?'easy':'medium'}>
                                {item.my_grade ? 'Ваша оценка · '+item.my_grade : item.passed ? 'Принято':'Доработка'}
                            </span> : <span>{item.has_link && item.has_file ? 'Код и файл' : item.has_file ? 'Файл' : 'Ссылка на код'}</span>}
                            <Icon path="m9 6 6 6-6 6"/>
                        </span>
                    </button>) :
                <div className="queue-empty" role="status">
                    <Icon path="M8 5H5v16h14V5h-3M9 3h6v4H9zM8 14l3 3 5-6"/>
                    <h2>{filtered ? 'Совпадений нет' : reviewed ? 'Проверенных решений пока нет' : 'Нет работ на проверке'}</h2>
                    {filtered ? <button className="subtle" onClick={()=>filter({q:'',project:''})}>Сбросить фильтры</button> :
                        <p>{reviewed ? 'Здесь появятся открытые работы с оценкой преподавателя или редактора' : 'Новые решения учеников появятся здесь автоматически'}</p>}
                </div>}
            </div>
            {data && data.pages>1 && !failed && <div className="queue-pages">
                <button className="subtle" disabled={loading || data.page===1} onClick={()=>filter({page:data.page-1})}>Назад</button>
                {data.page} из {data.pages}
                <button className="subtle" disabled={loading || data.page===data.pages} onClick={()=>filter({page:data.page+1})}>Далее</button>
            </div>}
        </section>
        {work && <FeedbackDialog key={work.id} queueId={work.id} official canAdvance={!reviewed && (data?.pending ?? 0)>1}
            onClose={(saved,next)=>{
                open(undefined)
                advance.current=!!next
                if (saved) notify('Оценка и комментарий отправлены')
                refresh()
            }}/>}
        <Snackbar message={notice} open={!!notice && !work && !loading} autoHideDuration={2600} onClose={()=>notify('')}/>
    </main>
}
