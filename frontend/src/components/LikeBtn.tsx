import { Favorite, FavoriteBorder, ThumbDown, ThumbDownOutlined } from '@mui/icons-material';
import { IconButton, Snackbar } from '@mui/material';
import { useState } from 'react';
import ApiService from '../services/ApiService';

type Vote = 'like' | 'dislike';
type Counts = Record<Vote, number>;
type Props = { submissionId: number; likeCount: number; dislikeCount: number };

export default function LikeBtn({ submissionId, likeCount, dislikeCount }: Props) {
    const [counts, setCounts] = useState<Counts>({ like: likeCount, dislike: dislikeCount });
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');

    async function change(vote: Vote, delta: number): Promise<Counts> {
        const send = vote === 'like' ? ApiService.postLikeByFeedbackId : ApiService.postDislikeByFeedbackId;
        const { data } = await send(submissionId, delta);
        return { like: data.like, dislike: data.dislike };
    }

    async function toggle(vote: Vote) {
        if (pending) return;
        const other = vote === 'like' ? 'dislike' : 'like';
        const delta = counts[vote] ? -1 : 1;
        const switchVote = delta === 1 && counts[other] > 0;
        setPending(true);
        setMessage('');
        setCounts({
            ...counts,
            [vote]: counts[vote] + delta,
            [other]: counts[other] - Number(switchVote),
        });
        let confirmed = counts;
        try {
            confirmed = await change(vote, delta);
            if (switchVote) {
                try {
                    confirmed = await change(other, -1);
                } catch (error) {
                    // Undo the first write if the second half of a switch fails.
                    confirmed = await change(vote, -1);
                    throw error;
                }
            }
        } catch {
            setMessage('Не удалось изменить реакцию');
        } finally {
            setCounts(confirmed);
            setPending(false);
        }
    }

    return <>
        {(['like', 'dislike'] as const).map(vote => {
            const active = counts[vote] > 0;
            return <IconButton key={vote} className="feedback-vote"
                aria-label={vote === 'like' ? 'Нравится' : 'Не нравится'}
                aria-pressed={active} aria-disabled={pending}
                color={active ? 'primary' : 'default'} onClick={() => toggle(vote)}>
                {vote === 'like'
                    ? active ? <Favorite /> : <FavoriteBorder />
                    : active ? <ThumbDown /> : <ThumbDownOutlined />}
                <span>{counts[vote]}</span>
            </IconButton>;
        })}
        <Snackbar open={Boolean(message)} message={message} autoHideDuration={2300}
            onClose={() => setMessage('')} />
    </>;
}
