import { Snackbar, Switch } from '@mui/material'
import { SubmissionItem } from '../models/types'
import { useState } from 'react'
import ApiService from '../services/ApiService'
import { Link, useLocation } from 'react-router-dom'
import FeedbackDialog from './FeedbackDialog'

export default function PaperSubmission({value, onChange, externalSubmission}: {
    value: SubmissionItem, onChange: (value: SubmissionItem) => void, externalSubmission?: boolean
}) {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const [failed, setFailed] = useState(false)
    const { search } = useLocation()
    async function change() {
        if (busy) return
        setBusy(true)
        try {
            await (value.is_visible ? ApiService.postSubmissionClose : ApiService.postSubmissionOpen)(value.id)
            onChange({...value, is_visible: !value.is_visible})
        } catch { setFailed(true) }
        finally { setBusy(false) }
    }
    if (externalSubmission) return <>
        <button className="row" onClick={() => setOpen(true)}>{value.name}<small>{value.user.first_name} {value.user.last_name} ↗</small></button>
        {open && <FeedbackDialog submission={value} open onClose={() => setOpen(false)} submissionId={value.id} />}
    </>
    return <div style={{display:'flex', alignItems:'center',flexWrap:'wrap'}}>
        <Link className="row" style={{flex:'1 1 190px'}} to={String(value.id)+search}>
            {value.name}<span className="tag">{Number(value.avg_grade) ? '★ '+Number(value.avg_grade).toFixed(1) : 'Без оценки'}</span>
        </Link>
        <label><Switch checked={value.is_visible} disabled={busy} onChange={change} />Открыто для проверки</label>
        <Snackbar open={failed} onClose={() => setFailed(false)} autoHideDuration={3000} message="Не удалось изменить видимость решения" />
    </div>
}
