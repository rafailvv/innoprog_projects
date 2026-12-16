import { Button, Dialog, DialogContent, DialogTitle, TextField } from '@mui/material'
import ApiService from '../services/ApiService'
import { useEffect, useRef, useState } from 'react'

export default function SubmissionDialog({open, submissionId, onClose}: {
    open: boolean, submissionId: number, onClose: (saved: boolean) => void
}) {
    const [github, setGithub] = useState('')
    const [file, setFile] = useState<File>()
    const [name, setName] = useState('')
    const [sending, setSending] = useState(false)
    const failure = useRef<HTMLParagraphElement>(null)
    const [failed, setFailed] = useState(false)
    // A disabled submit button loses keyboard focus while the request runs.
    useEffect(() => {
        if (failed && !sending) failure.current?.focus()
    }, [failed, sending])
    async function submit() {
        if (sending) return
        setFailed(false)
        setSending(true)
        try {
            await ApiService.postSubmissionByCheckPointId(submissionId, github.trim(), name.trim(), file)
            onClose(true)
        } catch { setFailed(true); setSending(false) }
    }
    return <Dialog open={open} onClose={() => !sending && onClose(false)}>
        <DialogTitle>Добавить решение
            <button type="button" className="dialog-close" disabled={sending} aria-label="Закрыть" onClick={() => onClose(false)}>×</button>
        </DialogTitle>
        <DialogContent>
            <TextField label="Название решения" value={name} onChange={e => setName(e.target.value)} required />
            <TextField label="Ссылка на код" value={github} onChange={e => setGithub(e.target.value)} placeholder="https://…" />
            <label className="file"><b>Выбрать файл</b>{file?.name || 'Файл не выбран'}<input type="file" onChange={e => setFile(e.target.files?.[0])} /></label>
            {failed && <p role="alert" ref={failure} tabIndex={-1}>Не удалось отправить решение. Проверьте ссылку и файл.</p>}
            <Button disabled={sending || !name.trim() || (!file && !github.trim())} aria-busy={sending}
                variant="contained" onClick={submit}>{sending ? 'Отправляем…' : 'Отправить'}</Button>
        </DialogContent>
    </Dialog>
}
