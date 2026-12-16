import { mediaPath } from '../http'
import { Avatar } from '@mui/material'
import LikeBtn from './LikeBtn'
import { FeedbackItem } from '../models/types'

export default function Feedback({feedback}: {feedback: FeedbackItem}) {
    const {user,grade,comment,date_time,id,like,dislike} = feedback
    return <article className="panel">
        <div className="company">
            <Avatar src={mediaPath(user.photo_fase)} />
            <div><b>{user.first_name} {user.last_name}</b><br/>
                <small>{user.position} {new Date(date_time).toLocaleString('ru-RU')}</small>
            </div>
            <span className="tag">★ {grade}</span>
        </div>
        <p style={{margin:'16px 0'}}>{comment}</p>
        <LikeBtn submissionId={id} likeCount={like} dislikeCount={dislike} />
    </article>
}
