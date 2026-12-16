import { useEffect, useRef, useState } from 'react'
import { CircularProgress, Dialog, DialogTitle } from '@mui/material'
import { isAxiosError } from 'axios'
import api, { mediaPath } from '../http'
import { CompanyItem, ProjectItem, CheckPointItem } from '../models/types'
import { Icon } from './Header'
import './Editor.css'

type Status = ProjectItem['status']
type Stage = Pick<CheckPointItem,'name'|'description'> & { id?:number, points:string }
type FileChange = File | null | undefined // null explicitly removes an existing asset
type Props = {
    project?: ProjectItem, steps?: CheckPointItem[], companiesOnly:boolean,
    saved:(status:Status)=>void, close:()=>void, refresh?:()=>void
}

function attachment(label:string, original:string|undefined, value:FileChange, set:(value:FileChange)=>void, image=true) {
    return <div className="upload">
        <label>{label}
            <input type="file" accept={image ? 'image/png,image/jpeg,image/webp' : '.pdf,.zip,.txt,.csv,.docx,.xlsx'}
                onChange={event => {
                    if (event.target.files?.length) set(event.target.files[0])
                    event.target.value = ''
                }} />
            <span>{value?.name || (original && value === undefined ? 'Заменить файл' : 'Выбрать файл')}</span>
        </label>
        {original && value === undefined && <a href={mediaPath(original)} target="_blank" rel="noreferrer">Открыть</a>}
        {value || (original && value === undefined) ? <button onClick={() => set(value ? undefined : null)}>
            {value ? 'Отменить выбор' : 'Удалить'}</button> :
            original && <button onClick={() => set(undefined)}>Восстановить</button>}
    </div>
}

async function write<T>(path:string, id:number|undefined, data:object, files:Record<string, FileChange>) {
    const form = new FormData()
    const removed:Record<string,boolean> = {}
    let bytes = 0
    for (const [key,file] of Object.entries(files)) {
        if (file) { form.append(key,file); bytes += file.size }
        if (file === null) removed['remove_'+key] = true
    }
    if (bytes > 9*1024*1024) throw Error('Общий размер файлов — до 9 МБ.')
    form.append('payload', JSON.stringify({...data,...removed}))
    return (await api.post<T>('/catalog/'+path+'/'+(id ? id+'/' : ''), form, {timeout:60000})).data
}

function message(error:unknown):string {
    if (!isAxiosError(error)) return error instanceof Error ? error.message : 'Ошибка сохранения.'
    const response = error.response
    if (response?.status === 403 || response?.status === 401) return 'Нет доступа. Проверьте вход через INNOPROG ID.'
    if (response?.status === 413) return 'Файлы слишком большие.'
    function first(value:unknown):string {
        if (typeof value === 'string') return value
        return value && typeof value === 'object' ? Object.values(value).map(first).find(Boolean) || '' : ''
    }
    return (typeof response?.data === 'object' && first(response.data)) || 'Не удалось подтвердить сохранение. Проверьте соединение и каталог.'
}

export default function Editor({project, steps, companiesOnly, close, saved, refresh}:Props) {
    const [companies, setCompanies] = useState<CompanyItem[]>()
    const [retry, reload] = useState(0)
    const [failed, fail] = useState(false)
    const [company, edit] = useState<Partial<CompanyItem>>()
    const [logo, setLogo] = useState<FileChange>()
    const [cover, setCover] = useState<FileChange>()
    const [file, setFile] = useState<FileChange>()
    const [tab, select] = useState(0)
    const [fields, set] = useState({
        name:project?.name || '', description:project?.description || '', company:project?.company.id || 0,
        difficulty:String(project?.difficulty || 'easy'), code_structure:project?.code_structure || '',
        assessment_criteria:project?.assessment_criteria || ''
    })
    const [stages, change] = useState<Stage[]>(() => (steps || []).map(({id,name,description,points}) =>
        ({id,name,description,points:String(points)})))
    const [busy, send] = useState(false)
    const [error, alert] = useState('')
    const [dirty, mark] = useState(false)
    const body = useRef<HTMLFieldSetElement>(null)
    const draft = !project || project.status === 'draft'

    useEffect(() => {
        const controller = new AbortController()
        api.get<CompanyItem[]>('/company/', {signal:controller.signal, timeout:12000})
            .then(({data}) => setCompanies(data)).catch(() => { if (!controller.signal.aborted) fail(true) })
        return () => controller.abort()
    }, [retry])

    useEffect(() => { body.current?.scrollTo(0,0) }, [tab, !!company])

    useEffect(() => {
        const viewport = window.visualViewport
        if (!viewport) return
        const paper = body.current?.closest<HTMLElement>('.MuiDialog-paper')
        const fit = () => {
            if (!paper) return
            paper.style.height = window.innerWidth <= 650 ? viewport.height + 'px' : ''
            if (body.current?.contains(document.activeElement)) {
                document.activeElement?.scrollIntoView({block:'nearest'})
            }
        }
        fit()
        viewport.addEventListener('resize', fit)
        return () => viewport.removeEventListener('resize', fit)
    }, [])

    function back() {
        if (busy) return
        if (company) { edit(undefined); setLogo(undefined); alert(''); return }
        if (!dirty || window.confirm('Закрыть без сохранения изменений проекта?')) close()
    }
    async function saveCompany() {
        if (!company?.name?.trim()) return alert('Введите название компании.')
        send(true)
        alert('')
        try {
            const row = await write<CompanyItem>('companies', company.id,
                {name:company.name, description:company.description, url:company.url}, {logo})
            setCompanies(list => [...(list || []).filter(c => c.id !== row.id),row])
            if (!companiesOnly) { set({...fields, company:row.id}); mark(true) }
            edit(undefined)
            setLogo(undefined)
            refresh?.()
        } catch (e) { alert(message(e)) }
        finally { send(false) }
    }
    async function save(status:Status) {
        if (!fields.name.trim() || !fields.company || (status === 'published' && !fields.description.trim())) {
            select(0)
            return alert(!fields.name.trim() ? 'Введите название проекта.' : !fields.company ? 'Выберите или добавьте компанию.' : 'Для публикации нужно описание.')
        }
        const invalid = stages.findIndex(s => !s.name.trim() || !Number.isInteger(+s.points) || +s.points < 1 || +s.points > 100)
        if (invalid >= 0 || (!stages.length && status === 'published')) {
            select(1)
            return alert(invalid >= 0 ? 'Проверьте название и баллы на этапе '+(invalid+1)+'.' : 'Добавьте хотя бы один этап.')
        }
        if (status === 'archived' && project?.status === 'published' &&
            !window.confirm('Перенести проект в архив? Участники сохранят доступ, но новые решения не принимаются.')) return
        send(true)
        alert('')
        try {
            const result = await write<ProjectItem>('projects', project?.id,
                {...fields, stages, status, version:project?.version}, {cover,file})
            saved(result.status)
        } catch (e) { alert(message(e)) }
        finally { send(false) }
    }
    function move(index:number, offset:number) {
        const copy = stages.slice()
        const [stage] = copy.splice(index,1)
        if (offset) copy.splice(index+offset,0,stage)
        else if (stage.name && !window.confirm('Убрать этап «'+stage.name+'»? Изменение применится при сохранении.')) return
        change(copy)
        mark(true)
    }
    function update(index:number, patch:Partial<Stage>) {
        change(stages.map((s,i) => i === index ? {...s,...patch} : s))
    }
    const title = company ? (company.id ? 'Изменить компанию' : 'Новая компания') :
        companiesOnly ? 'Компании' : project ? 'Изменить проект' : 'Новый проект'
    const editingProject = !companiesOnly && !company
    return <Dialog open className="editor" maxWidth={false} aria-labelledby="edit-title" onClose={back}>
        <DialogTitle id="edit-title">{title}<button aria-label="Закрыть" onClick={back} disabled={busy}>
            <Icon path="M5 5l14 14M19 5L5 19"/></button></DialogTitle>
        {editingProject && <div className="segments">
            {['Основное','Этапы','Материалы'].map((name,i) =>
                <button key={i} aria-pressed={tab === i} onClick={() => {select(i); alert('')}}>{name}</button>)}
        </div>}
        <fieldset ref={body} disabled={busy} onFocus={event => {
            if (event.target.matches('input:not([type=file]), textarea, select')) {
                event.target.scrollIntoView({block:'nearest'})
            }
        }} onChange={() => { if (editingProject) mark(true) }}>
            {failed ? <button className="subtle" onClick={() => {fail(false);reload(retry+1)}}>Загрузить компании ещё раз</button> :
            !companies ? <p role="status">Загружаем компании…</p> :
            company ? <>
                {company.id && <p>Изменения появятся во всех проектах этой компании.</p>}
                <label>Название компании<input maxLength={100} value={company.name || ''} onChange={e => edit({...company,name:e.target.value})}/></label>
                <label>Сайт<input type="url" placeholder="https://" maxLength={300} value={company.url || ''} onChange={e => edit({...company,url:e.target.value})}/></label>
                <label>О компании<textarea maxLength={1000} value={company.description || ''} onChange={e => edit({...company,description:e.target.value})}/></label>
                {attachment('Логотип · PNG, JPEG, WebP до 9 МБ',company.logo,logo,setLogo)}
            </> : companiesOnly ? <>
                {!companies.length && <p>Добавьте компанию, чтобы связать с ней первый проект.</p>}
                {companies.map(c => <button className="subtle" key={c.id} onClick={() => edit(c)}>
                    {c.name}<Icon path="m9 6 6 6-6 6"/></button>)}
            </> : tab === 0 ? <>
                <label>Название проекта<input maxLength={100} value={fields.name} onChange={e => set({...fields,name:e.target.value})} /></label>
                <div className="company-pick">
                    <label>Компания<select value={fields.company} onChange={e => set({...fields,company:+e.target.value})}>
                        <option value={0}>Выберите компанию</option>
                        {companies.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
                    </select></label>
                    <button className="subtle" aria-label="Добавить компанию" onClick={() => edit({})}><Icon path="M12 4v16M4 12h16"/></button>
                </div>
                <label>Сложность<select value={fields.difficulty} onChange={e => set({...fields,difficulty:e.target.value})}>
                    <option value="easy">Лёгкий</option><option value="medium">Средний</option><option value="hard">Сложный</option>
                </select></label>
                <label>Описание<textarea rows={4} maxLength={1000} value={fields.description} onChange={e => set({...fields,description:e.target.value})}/></label>
            </> : tab === 1 ? <>
                {!stages.length && <p>Разделите проект на этапы. Для публикации нужен хотя бы один.</p>}
                {stages.map((s,i) => <section key={i} className="stage">
                    <div className="actions"><strong>Этап {i+1}</strong>
                        <button aria-label="Выше" disabled={!i} onClick={() => move(i,-1)}><Icon path="M12 20V4m-7 7 7-7 7 7"/></button>
                        <button aria-label="Ниже" disabled={i === stages.length-1} onClick={() => move(i,1)}><Icon path="M12 4v16m-7-7 7 7 7-7"/></button>
                        <button aria-label="Удалить этап" onClick={() => move(i,0)}><Icon path="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></button>
                    </div>
                    <label>Название этапа<input maxLength={30} value={s.name} onChange={e => update(i,{name:e.target.value})}/></label>
                    <label>Задание<textarea maxLength={1000} value={s.description} onChange={e => update(i,{description:e.target.value})}/></label>
                    <label>Баллы · от 1 до 100<input type="number" inputMode="numeric" min="1" max="100" value={s.points} onChange={e => update(i,{points:e.target.value})}/></label>
                </section>)}
                <button className="subtle" disabled={stages.length >= 50} onClick={() => {
                    change([...stages,{name:'',description:'',points:'10'}]); mark(true)
                    requestAnimationFrame(() => body.current?.querySelectorAll('input')[stages.length*2]?.focus())
                }}>+ Добавить этап</button>
            </> : <>
                <p>Общий размер файлов — до 9 МБ.</p>
                {attachment('Обложка · PNG, JPEG, WebP',project?.cover,cover,value => {setCover(value);mark(true)})}
                {attachment('Задание · PDF, ZIP, TXT, DOCX, XLSX, CSV',project?.file,file,value => {setFile(value);mark(true)},false)}
                <label>Структура кода<textarea maxLength={1000} value={fields.code_structure} onChange={e => set({...fields,code_structure:e.target.value})}/></label>
                <label>Критерии оценивания<textarea maxLength={1000} value={fields.assessment_criteria} onChange={e => set({...fields,assessment_criteria:e.target.value})}/></label>
            </>}
        </fieldset>
        {error && <div className="edit-error" role="alert">{error}</div>}
        {companies && <div className="actions edit-footer">
            {busy ? <button disabled className="accent"><CircularProgress size={16} color="inherit"/>Отправляем…</button> :
            company ? <><button className="subtle" onClick={back}>Отмена</button><button className="accent" onClick={saveCompany}>Сохранить</button></> :
            companiesOnly ? <button className="accent" onClick={() => edit({})}>Добавить компанию</button> : <>
                <button className="subtle" onClick={() => save(draft ? 'draft' : 'archived')}>
                    {draft ? 'В черновики' : project?.status === 'published' ? 'В архив' : 'Сохранить'}</button>
                <button className="accent" onClick={() => save('published')}>
                    {project?.status === 'published' ? 'Сохранить' : 'Опубликовать'}</button>
            </>}
        </div>}
    </Dialog>
}
