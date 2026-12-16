import { mediaPath } from '../http'
import { Button, Dialog, DialogContent, DialogTitle, Rating, TextField } from '@mui/material'
import { useState } from 'react'
import { FeedbackRequest, SubmissionItem } from '../models/types'
import ApiService from '../services/ApiService'

export default function FeedbackDialog({onClose,open,submissionId,submission}: {
    open:boolean, submissionId:number, submission:SubmissionItem, onClose:(value:FeedbackRequest)=>void
}) {
    const [comment,setComment] = useState('')
    const [grade,setGrade] = useState(4)
    const [failed,setFailed] = useState(false)
    const [sending,setSending] = useState(false)
    const file = mediaPath(submission.file)
    const close = () => onClose({comment,grade})
    async function send() {
        if (sending) return
        setSending(true)
        try {
            await ApiService.postFeedbackBySubmissionId(submissionId,{comment,grade})
            close()
        } catch { setFailed(true) }
        finally { setSending(false) }
    }
    return <Dialog onClose={sending ? undefined : close} open={open}>
        <DialogTitle>{submission.name}</DialogTitle>
        <DialogContent>
            {/^https?:\/\//i.test(submission.github) && <a target="_blank" rel="noreferrer" href={submission.github}>Открыть код ↗</a>}
            {file && <a href={file} download>Скачать файл</a>}
            <strong>Оценка решения</strong>
            <Rating name="grade" value={grade} onChange={(_,v) => v && setGrade(v)} getLabelText={n => 'Оценка '+n} />
            <TextField required value={comment} label="Комментарий" multiline rows={4} onChange={e => setComment(e.target.value)} />
            {failed && <p role="alert">Не удалось сохранить оценку. Проверьте права на проверку решения.</p>}
            <Button disabled={sending || !comment.trim()} aria-busy={sending} variant="contained" onClick={send}>{sending ? 'Отправляем…' : 'Отправить'}</Button>
        </DialogContent>
    </Dialog>
}
