import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog, DialogTitle } from '@mui/material'
import { isAxiosError } from 'axios'
import api from '../http'
import Attachment, { FileChange } from './Attachment'
import { CompanyItem, ProjectItem, CheckPointItem } from '../models/types'
import { Icon } from './Header'
import { Stage, StagePanel, WritingField } from './ProjectFields'
import ProjectPreview from './ProjectPreview'
import './Editor.css'

type Status = ProjectItem['status']
const levels = {easy:'Лёгкий', medium:'Средний', hard:'Сложный'}
const limit = 9 * 1024 * 1024

type Props = {
    project?: ProjectItem, steps?: CheckPointItem[], companiesOnly:boolean,
    saved:(status:Status)=>void, close:()=>void, refresh?:()=>void
}

async function write<T>(path:string, id:number|undefined, data:object, files:Record<string, FileChange>) {
    const form = new FormData()
    const removed:Record<string,boolean> = {}
    let bytes = 0
    for (const [key,file] of Object.entries(files)) {
        if (file) { form.append(key,file); bytes += file.size }
        if (file === null) removed['remove_'+key] = true
    }
    if (bytes > limit) throw Error('Общий размер файлов — до 9 МБ')
    form.append('payload', JSON.stringify({...data,...removed}))
    return (await api.post<T>('/catalog/'+path+'/'+(id ? id+'/' : ''), form, {timeout:60000})).data
}

function message(error:unknown):string {
    if (!isAxiosError(error)) return error instanceof Error ? error.message : 'Ошибка сохранения'
    const response = error.response
    if (response?.status === 403 || response?.status === 401) return 'Нет доступа. Проверьте вход через INNOPROG ID'
    if (response?.status === 413) return 'Файлы слишком большие'
    function first(value:unknown):string {
        if (typeof value === 'string') return value
        return value && typeof value === 'object' ? Object.values(value).map(first).find(Boolean) || '' : ''
    }
    return (typeof response?.data === 'object' && first(response.data)) || 'Не удалось подтвердить сохранение. Проверьте соединение и каталог'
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
        ({key:id,id,name,description,points:String(points)})))
    const newKey = useRef(0)
    const [expanded, expand] = useState<number>()
    const [preview, show] = useState(false)
    const [removed, remember] = useState<{stage: Stage, index: number}[]>([])
    const total = stages.reduce((sum, stage) => sum + Number(stage.points), 0)
    const bytes = (cover?.size || 0) + (file?.size || 0)
    const [saving, send] = useState<Status | 'company'>()
    const busy = !!saving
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

    const editingCompany = !!company
    const positions = useRef<Record<string, number>>({})
    const panel = editingCompany ? 'company' : preview ? 'preview' : String(tab)
    useLayoutEffect(() => {
        body.current?.scrollTo(0, positions.current[panel] ?? 0)
    }, [panel])

    const pendingFocus = useRef<string>()
    function reveal(selector:string) {
        pendingFocus.current = selector
    }
    useLayoutEffect(() => {
        if (!pendingFocus.current) return
        const target = body.current?.querySelector<HTMLElement>(pendingFocus.current)
        pendingFocus.current = undefined
        target?.focus({preventScroll:true})
        target?.scrollIntoView({block:'nearest'})
    })

    function issue(page:number, selector:string, text:string) {
        show(false)
        select(page)
        alert(text)
        reveal(selector)
    }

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

    useEffect(() => {
        if (!dirty) return
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault()
            event.returnValue = true
        }
        window.addEventListener('beforeunload', warn)
        return () => window.removeEventListener('beforeunload', warn)
    }, [dirty])

    function dismiss() {
        if (busy) return
        if (!dirty || window.confirm('Закрыть без сохранения изменений проекта?')) close()
    }
    async function saveCompany() {
        if (!company?.name?.trim()) return alert('Введите название компании')
        send('company')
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
        finally { send(undefined) }
    }
    async function save(status:Status) {
        if (!fields.name.trim()) return issue(0, '#project-name', 'Введите название проекта')
        if (!fields.company) return issue(0, '#project-company', 'Выберите или добавьте компанию')
        if (status === 'published' && !fields.description.trim())
            return issue(0, '#project-description', 'Для публикации нужно описание')
        if (!stages.length && status === 'published')
            return issue(1, '#add-stage', 'Добавьте хотя бы один этап')
        const invalid = stages.findIndex(s => !s.name.trim() || !Number.isInteger(+s.points) || +s.points < 1 || +s.points > 100)
        if (invalid >= 0) {
            expand(stages[invalid].key)
            return stages[invalid].name.trim()
                ? issue(1, '#stage-points', 'Этап ' + (invalid+1) + ' — укажите от 1 до 100 баллов')
                : issue(1, '#stage-name', 'Введите название этапа ' + (invalid+1))
        }
        if (bytes > limit) return issue(2, '.drop-area', 'Общий размер файлов превышает 9 МБ')
        if (status === 'archived' && project?.status === 'published' &&
            !window.confirm('Перенести проект в архив? Участники сохранят доступ, но новые решения не принимаются')) return
        send(status)
        alert('')
        try {
            const result = await write<ProjectItem>('projects', project?.id,
                {...fields, stages:stages.map(({id,name,description,points}) => ({id,name,description,points})),
                    status, version:project?.version}, {cover,file})
            saved(result.status)
        } catch (e) {
            const reason = message(e)
            if (removed.length && reason.includes('удалить этап')) issue(1, '.undo-stage', reason)
            else if (reason.includes('изображени') || reason.includes('файл')) issue(2, '.drop-area', reason)
            else alert(reason)
        } finally { send(undefined) }
    }
    function move(index:number, offset:number) {
        alert('')
        const copy = stages.slice()
        const [stage] = copy.splice(index,1)
        if (offset) {
            copy.splice(index+offset,0,stage)
            reveal('.stage[data-open=true] .stage-head')
        } else {
            const example = project?.examples?.some(e => e.checkpoint === stage.id)
            if (example && !window.confirm('Вместе с этапом будет удалён учебный разбор. Убрать этап?')) return
            remember(items => [...items,{stage,index}])
            expand(undefined)
            reveal('.undo-stage')
        }
        change(copy)
        mark(true)
    }
    function restore() {
        const {stage,index} = removed[removed.length-1]
        const copy = stages.slice()
        copy.splice(index,0,stage)
        change(copy)
        expand(stage.key)
        alert('')
        remember(removed.slice(0,-1))
        reveal('.stage[data-open=true] .stage-head')
    }
    function addStage() {
        const key = --newKey.current
        change([...stages,{key,name:'',description:'',points:'10'}])
        expand(key)
        mark(true)
        alert('')
        reveal('#stage-name')
    }
    function update(index:number, patch:Partial<Stage>) {
        change(stages.map((s,i) => i === index ? {...s,...patch} : s))
    }
    const title = preview ? 'Предпросмотр' : company ? (company.id ? 'Изменить компанию' : 'Новая компания') :
        companiesOnly ? 'Компании' : project ? 'Изменить проект' : 'Новый проект'
    const editingProject = !companiesOnly && !company
    const secondary = draft ? 'draft' : 'archived'
    const size = bytes && bytes < 10486 ? '< 0,01' : (bytes / 1048576).toLocaleString('ru', {maximumFractionDigits:2})
    return <Dialog open className={editingProject ? 'editor project-editor' : 'editor'} maxWidth={false} aria-labelledby="edit-title" onClose={dismiss}>
        <DialogTitle id="edit-title">{company && !companiesOnly && <button aria-label="Вернуться к проекту" disabled={busy}
                onClick={() => {edit(undefined); setLogo(undefined); alert('')}}><Icon path="M20 12H4l7-7m-7 7 7 7" /></button>}
            <span>{title}</span>
            {editingProject && <button className="preview-switch" disabled={busy} aria-pressed={preview}
                aria-label={preview ? 'К редактированию' : 'Предпросмотр'} onClick={() => show(!preview)}>
                <Icon path={preview ? 'M20 12H4l7-7m-7 7 7 7' : 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'}/>
                <span>{preview ? 'К редактированию' : 'Предпросмотр'}</span>
            </button>}
            <button aria-label="Закрыть" onClick={dismiss} disabled={busy}>
            <Icon path="M5 5l14 14M19 5L5 19"/></button></DialogTitle>
        {editingProject && !preview && <div className="segments" role="group" aria-label="Раздел проекта">
            {['Основное','Этапы','Материалы'].map((name,i) =>
                <button key={i} disabled={busy} aria-pressed={tab === i} onClick={() => {select(i); alert('')}}>{name}</button>)}
        </div>}
        <fieldset className={editingProject ? undefined : "company-form"} ref={body} disabled={busy}
            onScroll={event => {positions.current[panel] = event.currentTarget.scrollTop}} onFocus={event => {
            if (event.target.matches('input:not([type=file]), textarea, select')) {
                event.target.scrollIntoView({block:'nearest'})
            }
        }} onChange={() => { if (editingProject) { mark(true); alert('') } }}>
            {failed ? <button className="subtle" onClick={() => {fail(false);reload(retry+1)}}>Загрузить компании ещё раз</button> :
            !companies ? <p role="status">Загружаем компании…</p> :
            company ? <>
                {company.id && <p>Изменения появятся во всех проектах этой компании</p>}
                <Attachment kind="logo" original={company.logo} value={logo} onChange={setLogo} />
                <label>Название компании<input maxLength={100} value={company.name || ''} onChange={e => edit({...company,name:e.target.value})}/></label>
                <label>Сайт<input type="url" placeholder="https://" maxLength={300} value={company.url || ''} onChange={e => edit({...company,url:e.target.value})}/></label>
                <label>О компании<textarea rows={5} maxLength={1000} value={company.description || ''} onChange={e => edit({...company,description:e.target.value})}/></label>
            </> : companiesOnly ? <>
                {!companies.length && <p>Добавьте компанию, чтобы связать с ней первый проект</p>}
                {companies.map(c => <button className="subtle" key={c.id} onClick={() => edit(c)}>
                    {c.name}<Icon path="m9 6 6 6-6 6"/></button>)}
            </> : preview ? <ProjectPreview fields={fields} company={companies.find(c => c.id === fields.company)}
                stages={stages} cover={cover === undefined ? project?.cover : cover || undefined}
                file={file?.name || (file === undefined && project?.file ? 'Материалы прикреплены' : undefined)}
                examples={project?.examples} /> : tab === 0 ? <>
                <label>Название проекта<input id="project-name" placeholder="Например, Лаборатория сортировок" maxLength={100}
                    value={fields.name} onChange={e => set({...fields,name:e.target.value})} /></label>
                <div className="company-pick">
                    <label>Компания<select id="project-company" value={fields.company} onChange={e => set({...fields,company:+e.target.value})}>
                        <option value={0}>Выберите компанию</option>
                        {companies.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
                    </select></label>
                    <button className="subtle" aria-label="Добавить компанию" title="Добавить компанию"
                        onClick={() => {alert('');edit({})}}><Icon path="M12 4v16M4 12h16"/></button>
                </div>
                <div role="group" aria-label="Сложность"><strong>Сложность</strong>
                    <div className="levels">
                        {Object.entries(levels).map(([key,label]) => <button key={key} data-level={key}
                            aria-pressed={fields.difficulty === key} onClick={() => {set({...fields,difficulty:key});mark(true)}}>{label}</button>)}
                    </div>
                </div>
                <WritingField id="project-description" label="Описание" value={fields.description} rows={7}
                    placeholder="Для кого этот проект, какую задачу он решает и что получится в итоге"
                    onChange={description => set({...fields,description})}/>
            </> : tab === 1 ? <>
                <div className="stage-summary">
                    <strong>Этапов — {stages.length}</strong><span>Всего баллов — {total}</span>
                </div>
                {!stages.length && <div className="stage-empty">
                    <strong>С чего начнёт ученик?</strong>
                    <p>Разделите работу на шаги. Для каждого укажите задание и количество баллов от 1 до 100</p>
                </div>}
                {removed.length > 0 && <button className="subtle undo-stage" disabled={stages.length >= 50} onClick={restore}>
                    Вернуть этап «{removed[removed.length-1].stage.name || 'Новый этап'}»
                </button>}
                {stages.map((s,i) => <StagePanel key={s.key} stage={s} index={i} count={stages.length}
                    open={expanded === s.key} toggle={() => expand(expanded === s.key ? undefined : s.key)}
                    move={offset => move(i,offset)} update={patch => update(i,patch)} />)}
                <button className="subtle" id="add-stage" disabled={stages.length >= 50} onClick={addStage}>
                    <Icon path="M12 4v16M4 12h16"/>{stages.length >= 50 ? 'Достигнут лимит в 50 этапов' : 'Добавить этап'}
                </button>
            </> : <>
                <div className="file-budget" data-over={bytes > limit}>
                    <strong>Новые файлы</strong>
                    <span aria-live="polite">{size} из 9 МБ</span>
                    <progress max={limit} value={bytes} aria-label="Размер новых файлов"/>
                    {bytes > limit && <span>Уменьшите размер обложки или материалов</span>}
                </div>
                <Attachment kind="cover" original={project?.cover} value={cover} onChange={value => {setCover(value);mark(true);alert('')}} />
                <Attachment kind="file" original={project?.file} value={file} onChange={value => {setFile(value);mark(true);alert('')}} />
                <WritingField label="Структура кода" value={fields.code_structure}
                    placeholder="Какие модули нужны и как они связаны"
                    onChange={code_structure => set({...fields,code_structure})}/>
                <WritingField label="Критерии оценивания" value={fields.assessment_criteria}
                    placeholder="Что проверит преподаватель и как получить высшую оценку"
                    onChange={assessment_criteria => set({...fields,assessment_criteria})}/>
            </>}
        </fieldset>
        {error && <div className="edit-error" role="alert">{error.replace(/\.$/, '')}</div>}
        {companies && <div className="actions edit-footer">
            {company ? <>
                <button className="subtle" disabled={busy} onClick={dismiss}>Отмена</button>
                <button className="accent" disabled={busy} aria-busy={busy} onClick={saveCompany}>
                    {busy ? 'Сохраняем…' : 'Сохранить'}
                </button>
            </> : companiesOnly ? <button className="accent" onClick={() => edit({})}>Добавить компанию</button> : <>
                <button className="subtle" disabled={busy} aria-busy={saving === secondary} onClick={() => save(secondary)}>
                    {saving === secondary ? 'Сохраняем…' : draft ? 'В черновики' : project?.status === 'published' ? 'В архив' : 'Сохранить'}
                </button>
                <button className="accent" disabled={busy} aria-busy={saving === 'published'} onClick={() => save('published')}>
                    {saving === 'published' ? 'Сохраняем…' : project?.status === 'published' ? 'Сохранить' : 'Опубликовать'}
                </button>
            </>}
        </div>}
    </Dialog>
}
