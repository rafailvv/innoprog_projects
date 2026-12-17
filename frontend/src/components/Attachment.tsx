import { useEffect, useRef, useState } from 'react'
import { mediaPath } from '../http'
import { Icon } from './Header'

export type FileChange = File | null | undefined // null removes a stored asset

type Props = {
    kind: 'logo' | 'cover' | 'file'
    original?: string
    value: FileChange
    onChange: (value: FileChange) => void
}

const labels = { logo: 'Логотип компании', cover: 'Обложка проекта', file: 'Материалы проекта' }
const documents = ['pdf', 'zip', 'txt', 'docx', 'xlsx', 'csv']
const images = ['image/png', 'image/jpeg', 'image/webp']

export default function Attachment({kind, original, value, onChange}: Props) {
    const input = useRef<HTMLInputElement>(null)
    const [drag, setDrag] = useState(false)
    const [error, setError] = useState('')
    const [preview, setPreview] = useState<string>()
    const image = kind !== 'file'
    const stored = value === undefined ? mediaPath(original) : undefined
    const source = value ? preview : stored
    const label = labels[kind]
    const action = value || stored ? 'Заменить' : 'Выбрать файл'
    useEffect(() => {
        if (!value || !image) return
        const url = URL.createObjectURL(value)
        setPreview(url)
        return () => URL.revokeObjectURL(url)
    }, [value, image])

    function choose(files: FileList | null) {
        if (input.current?.matches(':disabled') || !files?.length) return
        if (files.length !== 1) return setError('Выберите один файл')
        const file = files[0]
        if (file.size > 9 * 1024 * 1024) return setError('Размер файла превышает 9 МБ')
        if (!file.size) return setError('Файл пуст')
        if (image ? !images.includes(file.type) : !documents.some(ext => file.name.toLowerCase().endsWith('.' + ext))) {
            return setError('Неподдерживаемый формат файла')
        }
        setError('')
        onChange(file)
    }

    return <div className="upload">
        <input hidden ref={input} type="file" aria-label={label}
            accept={image ? images.join(',') : documents.map(ext => '.' + ext).join(',')}
            onChange={event => { choose(event.target.files); event.target.value = '' }} />
        <button type="button" className="drop-area" data-drag={drag} aria-label={label + ' — ' + action}
            onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files) }}>
            <span className={'preview ' + kind + '-preview'}>
                {source && image ? <img alt="" src={source} /> : <Icon path="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6" />}
            </span>
            <span className="upload-copy">
                <strong>{label}</strong>
                <span className="drag-hint">Перетащите файл сюда</span>
                <span>{image ? 'PNG, JPEG, WebP' : 'PDF, ZIP, TXT, DOCX, XLSX, CSV'} · до 9 МБ</span>
            </span>
            <span className="upload-action">{action}</span>
        </button>
        {error && <span role="alert">{error}</span>}
        {(original || value) && <div className="upload-tools">
            {value ? <span>{value.name}</span> : stored ?
                <a href={stored} target="_blank" rel="noreferrer">Открыть файл ↗</a> : <span>Удалится при сохранении</span>}
            <button type="button" onClick={() => {setError(''); onChange(stored ? null : undefined)}}>
                {value ? 'Отменить выбор' : stored ? 'Удалить' : 'Восстановить'}
            </button>
        </div>}
    </div>
}
