import { Dialog, DialogTitle } from '@mui/material'
import { isAxiosError } from 'axios'
import { useState } from 'react'
import { CheckPointItem, SubmissionItem } from '../models/types'
import ApiService from '../services/ApiService'
import { Icon } from './Header'

export default function SubmissionDialog({step, previous, onClose}: {
    step:CheckPointItem, previous?:SubmissionItem, onClose:(saved?:SubmissionItem)=>void
}) {
    const [github, link] = useState('')
    const [file, attach] = useState<File>()
    const [name, title] = useState(step.name)
    const [sending, send] = useState(false)
    const [error, fail] = useState('')
    const [drag, highlight] = useState(false)
    function choose(files: FileList | null) {
        if (sending || !files?.length) return
        if (files.length > 1) return fail('Объедините файлы в ZIP-архив')
        if (!files[0].size) return fail('Файл пуст')
        if (files[0].size > 9 * 1024 * 1024) return fail('Для файла больше 9 МБ укажите ссылку')
        fail('')
        attach(files[0])
    }
    function close() {
        if (!sending && (!(file || github || name !== step.name) || window.confirm('Закрыть без отправки решения?'))) onClose()
    }
    async function submit() {
        if (sending) return
        if (!name.trim()) return fail('Укажите название решения')
        if (!file && !github.trim()) return fail('Прикрепите файл или укажите ссылку на код')
        if (github.trim()) {
            try {
                const url = new URL(github.trim())
                if (!/^https?:\/\/[^\s]+$/i.test(github.trim()) || !url.hostname) throw Error()
            } catch { return fail('Укажите полную ссылку с https:// или http://') }
        }
        fail('')
        send(true)
        try {
            const result = await ApiService.postSubmissionByCheckPointId(step.id,github.trim(),name.trim(),file,previous?.id)
            onClose(result.data)
        } catch (e) {
            const status = isAxiosError(e) && e.response?.status
            fail(status === 409 ? 'Версия изменилась. Обновите список решений перед повторной отправкой' :
                status === 413 ? 'Файл слишком большой. Отправьте ссылку на код' :
                'Не удалось отправить решение. Проверьте соединение и повторите попытку')
            send(false)
        }
    }
    return <Dialog open className="work-dialog" aria-labelledby="send-heading" onClose={close}>
        <DialogTitle id="send-heading">{previous ? 'Новая версия' : 'Отправить решение'}
            <button disabled={sending} className="dialog-close" aria-label="Закрыть" onClick={close}>×</button>
        </DialogTitle>
        <div className="work-form">
            <p>{previous ? 'Предыдущая версия станет доступна только вам. Оценки и комментарии сохранятся' :
                'Прикрепите файл или ссылку на код. Проверьте доступ к репозиторию'}</p>
            <label>Название решения<input disabled={sending} maxLength={100} value={name} onChange={e => title(e.target.value)}/></label>
            <label>Ссылка на код<input disabled={sending} type="url" maxLength={100} autoCapitalize="none" placeholder="https://…" value={github} onChange={e => {link(e.target.value);fail('')}}/></label>
            <label className="send-file" data-drag={drag} onDragOver={e=>{e.preventDefault();highlight(true)}} onDragLeave={()=>highlight(false)}
                onDrop={e=>{e.preventDefault();highlight(false);choose(e.dataTransfer.files)}}>
                <Icon path="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6"/>
                {file ? file.name : 'Выберите или перетащите файл'}
                <small>{file ? Math.ceil(file.size / 1024) + ' КБ · Заменить' : 'Один файл до 9 МБ'}</small>
                <input type="file" aria-label="Файл решения" disabled={sending} onChange={e=>{choose(e.target.files);e.target.value=''}}/>
            </label>
            {file && <button className="light-action" disabled={sending} onClick={()=>{attach(undefined);fail('')}}>Убрать файл</button>}
            <small>Решение увидят проверяющие. После двух положительных проверок оно может стать доступно участникам</small>
        </div>
        {error && <div role="alert">{error}</div>}
        <div className="work-footer"><button className="subtle" disabled={sending} onClick={close}>Отмена</button>
            <button className="accent" disabled={sending} aria-busy={sending} onClick={submit}>{sending ? 'Отправляем…' : 'Отправить'}</button>
        </div>
    </Dialog>
}
