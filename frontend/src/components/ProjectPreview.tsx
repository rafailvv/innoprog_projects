import { useEffect, useState } from 'react'
import { CompanyItem, Difficulty, ProjectExample } from '../models/types'
import { mediaPath } from '../http'
import { LevelBadge } from './Levels'
import { Example, Text } from './Guide'
import type { Stage } from './ProjectFields'

type Props = {
    fields: { name:string, difficulty:string, description:string, code_structure:string, assessment_criteria:string }
    company?: CompanyItem
    cover?: string | File
    file?: string
    stages: Stage[]
    examples?: ProjectExample[]
}

export default function ProjectPreview({fields, company, cover, file, stages, examples}: Props) {
    const [src, setSrc] = useState<string>()
    useEffect(() => {
        if (!(cover instanceof File)) return
        const url = URL.createObjectURL(cover)
        setSrc(url)
        return () => URL.revokeObjectURL(url)
    }, [cover])
    const image = typeof cover === 'string' ? mediaPath(cover) : src
    return <article className="project-preview">
        {image && <img className="project-cover" src={image} alt="Обложка проекта" />}
        <div className="company">
            {company?.logo && <span className="logo"><img src={mediaPath(company.logo)} alt=""/></span>}
            <strong>{company?.name || 'Компания не выбрана'}</strong>
            <LevelBadge value={fields.difficulty as Difficulty} />
        </div>
        <h2>{fields.name.trim() || 'Проект без названия'}</h2>
        <Text value={fields.description.trim() || 'Добавьте описание на вкладке «Основное»'}/>
        {examples?.filter(e => e.primary && stages.some(s => s.id === e.checkpoint)).map(e => <Example key={e.id} example={e} />)}
        {file && <p className="preview-file">{file}</p>}
        <h3>Этапы проекта</h3>
        {!stages.length && <p>Добавьте хотя бы один этап для публикации</p>}
        {stages.map((s,i) => <details key={s.key}>
            <summary>{i+1}. {s.name || 'Новый этап'} · {s.points || '—'} б.</summary>
            <Text value={s.description || 'Задание пока не заполнено'}/>
            {examples?.filter(e => e.checkpoint === s.id).map(e => <Example key={e.id} example={e} />)}
        </details>)}
        {fields.code_structure && <><h3>Структура кода</h3><Text value={fields.code_structure}/></>}
        {fields.assessment_criteria && <><h3>Критерии оценивания</h3><Text value={fields.assessment_criteria} scale={!!examples?.length}/></>}
        {company?.description && <><h3>О компании</h3><Text value={company.description}/></>}
    </article>
}
