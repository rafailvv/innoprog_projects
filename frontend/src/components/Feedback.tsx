import LikeBtn from './LikeBtn'
import { FeedbackItem } from '../models/types'
import { WorkTime } from './WorkInfo'

export default function Feedback({feedback}: {feedback: FeedbackItem}) {
    const {user,grade,comment,date_time,id,like,dislike} = feedback
    const role = user.teacher ? 'Преподаватель' : feedback.editor_review ? 'Редактор' : 'Участник'
    const name = [user.first_name,user.last_name].filter(Boolean).join(' ')
    return <article className="panel review">
        <div className="review-author">
            <span className="portrait" aria-hidden="true">{(name || role).slice(0,1)}</span>
            <div className="work-copy"><strong>{name || role}</strong>
                <small>{name && role+' · '}<WorkTime date={date_time}/></small>
            </div>
            <strong className="work-status" data-level={grade>=4?'easy':'medium'}>{grade} / 5</strong>
        </div>
        <p>{comment}</p>
        <div className="review-votes"><span>Отзыв полезен?</span><LikeBtn submissionId={id} likeCount={like} dislikeCount={dislike}/></div>
    </article>
}
